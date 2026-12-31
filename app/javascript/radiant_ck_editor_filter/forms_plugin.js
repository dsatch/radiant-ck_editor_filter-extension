// "Add from the site": a menu of what a page can show from the rest of the
// site, such as a list of pages, for people who don't know Radius. Each has
// a short form, which writes ordinary Radius tags (forms.js). In the text
// it's a card saying what visitors will see, or a label in a sentence, and
// opening one gives its form back. Tags already in a text are shown the same
// way where a form would write them just so.
//
// The site's part (config siteForms): words, tags (the ones the forms may
// need, that the site has) and snippets, by name. Without words there's no
// menu, and tags are shown as they're written: that's so for messages. The
// pages come from the link form's search (links_plugin.js).
import {
  Plugin, Command, View, ButtonView, ListView, ListItemView, ListItemGroupView, ModelLiveRange, createDropdown
} from "ckeditor5"
import { FORMS, ORDERS, DETAIL_NAMES, known, say } from "radiant_ck_editor_filter/forms"
import { RadiusTags } from "radiant_ck_editor_filter/radius_plugin"
import { SiteLinks } from "radiant_ck_editor_filter/links_plugin"

const MENU = [["pages", ["list", "text", "detail", "around"]], ["reused", ["snippet"]], ["other", ["code"]]]
const WAIT = 250
let ids = 0

export class SiteForms extends Plugin {
  static get requires() { return [RadiusTags, SiteLinks] }

  init() {
    const { words, tags = [], snippets = [] } = this.editor.config.get("siteForms") || {}
    if (!words) return
    Object.assign(this, { words, tags: new Set(tags), snippets, looking: new Set() })
    this.radius = this.editor.plugins.get(RadiusTags)
    this.links = this.editor.plugins.get(SiteLinks)
    this.radius.forms = this
    this.menu()
  }

  // What radius.js asks of each part of a text.
  recognise = (code, inside) => {
    const found = known(code, this.words.page, inside)
    return found && (found.form.block ? "box" : "line")
  }

  codeOf(element) {
    return element.getAttribute(element.is("element", "radiusTag") ? "tag" : "html")
  }

  knownIn(element) {
    return known(this.codeOf(element), this.words.page, this.radius.scan(element.root).away.has(element))
  }

  // What to show for a tag or box, if it's a form's work.
  shown(element) {
    const found = this.knownIn(element)
    if (!found) return null
    const { name, values } = found
    return { name: this.words.forms[name].name, about: say(name, values, this.words, (id) => this.title(id)), short: name === "detail" }
  }

  // A page's title, once it's been looked up.
  title(id) {
    const { words } = this, { pages, pagesUrl } = this.links
    const page = pages.get(id)
    if (page) return page.status ? `${page.title} (${page.status})` : page.title
    const numbered = (page === null ? words.missing : words.numbered).replace("%{id}", id)
    if (page === undefined && pagesUrl && !this.looking.has(id)) this.lookUp(id)
    return numbered
  }

  async lookUp(id) {
    this.looking.add(id)
    try {
      const page = (await this.links.ask(id)).find((one) => one.id === id)
      this.links.pages.set(id, page || null)
    } catch {
      return // it's shown by its number
    }
    if (this.editor.state === "destroyed") return
    this.radius.refresh((element) => new RegExp(`\\b${id}\\b`).test(this.codeOf(element)))
    this.renamed?.()
  }

  menu() {
    const { editor, words } = this
    const command = new AddCommand(editor)
    editor.commands.add("siteForms", command)
    editor.ui.componentFactory.add("siteForms", (locale) => {
      const dropdown = createDropdown(locale)
      dropdown.buttonView.set({ label: words.button, withText: true, class: "site-forms-button" })
      dropdown.bind("isEnabled").to(command, "isEnabled")
      dropdown.once("change:isOpen", () => {
        const list = new ListView(locale)
        list.ariaLabel = words.button
        for (const [group, names] of MENU) {
          const rows = names.filter((name) => !FORMS[name]?.needs || this.tags.has(FORMS[name].needs))
          if (!rows.length) continue
          const view = new ListItemGroupView(locale)
          view.label = words.groups[group]
          view.items.addMany(rows.map((name) => this.row(name)))
          list.items.add(view)
        }
        dropdown.panelView.children.add(list)
        list.delegate("execute").to(dropdown)
        dropdown.on("change:isOpen", (_event, _name, open) => open && list.focus())
        list.focus()
      }, { priority: "highest" })
      return dropdown
    })
  }

  row(name) {
    const { locale } = this.editor, { words } = this
    const item = new ListItemView(locale), button = new ButtonView(locale), about = new View(locale)
    button.set({ label: words.forms[name].name, withText: true, class: "site-form-choice" })
    about.setTemplate({ tag: "span", attributes: { class: ["site-form-about"] }, children: [{ text: words.forms[name].about }] })
    button.children.add(about)
    button.delegate("execute").to(item)
    button.on("execute", () => name === "code" ? this.radius.code({ after: true }) : this.form(name))
    item.children.add(button)
    return item
  }

  // Opens the form a tag or box was made with. False if there isn't one.
  open(element) {
    const found = this.knownIn(element)
    if (found) this.form(found.name, found.values, element)
    return Boolean(found)
  }

  // A form, for something new or in place of element.
  form(name, values = FORMS[name].start, element = null) {
    const { editor, words, radius } = this
    const { model } = editor
    const place = ModelLiveRange.fromRange(model.document.selection.getFirstRange())
    const given = structuredClone(values)
    const write = () => FORMS[name].write(given, words.page)
    const began = element && write()
    const gone = () => element && !element.root.rootName
    const fields = new FormFields(this, name, given, () => told())
    const content = new View(editor.locale)
    const said = make("p", { className: "site-form-said" }), wrong = make("p", { className: "site-form-wrong" })
    wrong.setAttribute("role", "alert")
    const wrote = make("pre"), codes = make("details", {}, make("summary", { textContent: words.writes }), wrote)
    content.setTemplate({ tag: "div", attributes: { class: ["ck", "radius-change", "site-form"] }, children: [fields.element, said, codes, wrong] })
    content.focus = () => fields.focus()
    const told = () => {
      const missing = FORMS[name].missing?.(given)
      said.hidden = codes.hidden = Boolean(missing)
      if (missing) return
      wrong.textContent = ""
      said.replaceChildren(make("b", { textContent: words.onPage }), ` ${say(name, given, words, (id) => this.title(id))}`)
      wrote.textContent = write()
    }
    this.renamed = () => { fields.renamed(); told() }
    told()
    const finish = () => {
      const missing = FORMS[name].missing?.(given)
      if (missing) return void (wrong.textContent = words.needed[missing])
      const code = write()
      if (gone() || code === began) return true
      model.change((writer) => {
        if (element) return writer.setAttribute(element.is("element", "radiusTag") ? "tag" : "html", code, element)
        if (place.root.rootName !== "$graveyard") writer.setSelection(place.toRange())
        radius.add(code, { inline: name === "detail" })
      })
      return true
    }
    radius.box({
      title: element ? words.change.replace("%{name}", words.forms[name].name) : words.forms[name].name,
      content, save: element ? radius.words.save : radius.words.insertButton, finish,
      others: [
        { label: words.editCode, run: () => FORMS[name].missing?.(given) ? finish() : this.asCode(write(), element, place.toRange(), name) },
        ...(element ? [{ label: words.remove, run: () => { if (!gone()) radius.removeWhole(element); return true } }] : [])
      ],
      closed: () => { this.renamed = null; fields.stop(); place.detach() }
    })
    fields.onSize = () => editor.plugins.get("Dialog").view?.updatePosition()
  }

  // The form's code to be changed by hand. What a form can't show again is
  // left in the text as code.
  asCode(code, element, range, name) {
    const { editor, radius } = this
    editor.plugins.get("Dialog").hide()
    radius.ask({
      title: radius.words.code, value: code, rows: 14, save: element ? radius.words.save : radius.words.insertButton,
      done: (text) => editor.model.change((writer) => {
        if (element ? !element.root.rootName : range.root.rootName === "$graveyard") return
        if (element && text === code) return
        if (element && !text) return radius.removeWhole(element)
        writer.setSelection(...(element ? [element, "on"] : [range]))
        if (element) radius.put(text)
        else if (text) radius.add(text, { inline: name === "detail" })
      })
    })
  }
}

// Not in a code block, which holds words to be read.
class AddCommand extends Command {
  refresh() {
    const { selection } = this.editor.model.document
    this.isEnabled = selection.rangeCount === 1 && !selection.focus.findAncestor("codeBlock", { includeSelf: true })
  }
}

// The choices of one form, as fields that change given and then say so.
class FormFields {
  constructor(forms, name, given, changed) {
    Object.assign(this, { forms, words: forms.words, name, given, changed, onSize: () => {} })
    this.element = make("div", { className: "site-form-fields" })
    // The dialog takes Tab, to go round its own parts. Here it goes from
    // field to field, as in any form.
    this.element.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") event.stopPropagation()
    })
    this.draw()
  }

  focus() { this.element.querySelector("input:checked, input:not([type=radio]), select")?.focus() }
  stop() { clearTimeout(this.timer); this.asking?.abort() }

  draw() {
    this.names = []
    this.element.replaceChildren(...this[this.name]().flat().filter(Boolean))
    this.onSize()
  }

  renamed() { this.names.forEach((write) => write()) }

  // A choice that changes which fields there are.
  redraw(key) {
    this.draw()
    this.element.querySelector(`[name$="-${key}"]:checked, select[name$="-${key}"]`)?.focus()
  }

  has(tag) { return this.forms.tags.has(tag) }

  list() {
    const { words, given, forms } = this, { from, as, number } = given
    const related = from === "related"
    const froms = ["here", "one", "many", "two", ...(this.has("related_pages:each") || related ? ["related"] : [])]
    const shows = [["date"], ["words", "truncated"], ["picture", "assets:first"]].filter(([one, tag]) => !tag || this.has(tag) || given.show.includes(one))
    return [
      this.choice("from", words.from, froms.map((one) => [one, words.froms[one]]), true),
      (from === "one" || from === "two") && this.page("page"),
      from === "many" && this.page("pages", words.manyHint),
      !related && [
        this.input("number", words.number, { type: "number", min: 0, max: 500 }, words.numberHint),
        this.ticks("paged", "", [["paged", words.atATime]])
      ],
      this.menu("order", words.order, ORDERS.map((one, at) => [one, words.orders[at]])),
      (forms.snippets.length > 0 && this.has("snippet") || as === "snippet") &&
        this.choice("as", words.as, ["list", "snippet"].map((one) => [one, words.ases[one]]), true),
      as === "snippet" ? this.snippets() : this.ticks("show", words.show, shows.map(([one]) => [one, words.shows[one]]))
    ]
  }

  text() {
    const { words, given } = this
    const parts = this.forms.links.pages.get(given.page)?.parts
    return [
      this.page("page"),
      parts?.length ? this.menu("part", words.part, [...new Set([...parts, given.part])].map((one) => [one, one === "body" ? words.body : one]))
        : given.page && this.input("part", words.part, { type: "text" }, words.partHint)
    ]
  }

  detail() { return [this.choice("what", this.words.what, DETAIL_NAMES.map((one) => [one, this.words.details[one]]))] }
  around() { return [this.menu("order", this.words.around, ORDERS.map((one, at) => [one, this.words.orders[at]]).slice(1))] }
  snippet() { return [this.snippets()] }

  snippets() {
    const { words, given } = this
    const names = [...new Set([...this.forms.snippets, ...(given.snippet ? [given.snippet] : [])])]
    return this.menu("snippet", words.snippet, [["", names.length ? words.choose : words.noSnippets], ...names.map((one) => [one, one])])
  }

  // Each kind of field.
  choice(key, label, options, redraws = false) {
    const name = `site-form-${++ids}-${key}`
    return group(label, options.map(([value, words]) => labelled(make("input", {
      type: "radio", name, value, checked: this.given[key] === value,
      onchange: () => { this.given[key] = value; if (redraws) this.redraw(key); this.changed() }
    }), words)))
  }

  ticks(key, label, options) {
    const { given } = this, several = Array.isArray(given[key])
    return group(label, options.map(([value, words]) => labelled(make("input", {
      type: "checkbox", checked: several ? given[key].includes(value) : given[key],
      onchange: ({ target }) => {
        given[key] = several ? [...given[key].filter((one) => one !== value), ...(target.checked ? [value] : [])] : target.checked
        this.changed()
      }
    }), words)))
  }

  menu(key, label, options) {
    const select = make("select", { id: `site-form-${++ids}-${key}`, name: `site-form-${ids}-${key}` },
      ...options.map(([value, words]) => make("option", { value, textContent: words })))
    select.value = this.given[key]
    select.onchange = () => { this.given[key] = select.value; this.changed() }
    return field(select, label)
  }

  input(key, label, properties, hint) {
    const box = make("input", { ...properties, id: `site-form-${++ids}-${key}`, value: this.given[key] })
    box.oninput = () => {
      this.given[key] = properties.type === "number" ? Math.max(0, Math.floor(Number(box.value)) || 0) : box.value.replace(/["<>]/g, "").trim()
      this.changed()
    }
    return field(box, label, hint)
  }

  // One page, or several, found by title. Without a page search, by number.
  page(key, hint) {
    const { words, given, forms } = this, { links } = forms, several = key === "pages"
    const chosen = make("ul", { className: "site-form-pages" }), found = make("div", { className: "site-form-found" })
    const box = make("input", { type: "text", id: `site-form-${++ids}-${key}`, autocomplete: "off" })
    const all = () => several ? given.pages : given.page ? [given.page] : []
    const set = (pages) => {
      given[key] = several ? pages : pages.at(-1) || null
      if (this.name === "text") given.part = "body"
      show()
      if (this.name === "text") { this.draw(); this.element.querySelector("input")?.focus() }
      this.changed()
      this.onSize()
    }
    const show = () => chosen.replaceChildren(...all().map((id) => make("li", {}, forms.title(id), " ", make("button", {
      type: "button", textContent: words.takeOff, ariaLabel: `${words.takeOff}: ${forms.title(id)}`, onclick: () => { set(all().filter((one) => one !== id)); box.focus() }
    }))))
    const choose = (id) => {
      if (!all().includes(id)) set([...all(), id])
      box.value = ""
      found.replaceChildren()
      if (box.isConnected) box.focus()
    }
    box.onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing) return
      event.preventDefault()
      if (!links.pagesUrl && Number(box.value) > 0) choose(Number(box.value))
      else found.querySelector("button")?.focus()
    }
    if (links.pagesUrl) box.oninput = () => {
      this.stop()
      const query = box.value.trim()
      if (!query) return found.replaceChildren()
      this.timer = setTimeout(async () => {
        const asking = this.asking = new AbortController()
        let pages = null
        try { pages = await links.ask(query, asking.signal) } catch { /* said below */ }
        if (asking.signal.aborted || !box.isConnected) return
        found.replaceChildren(...(pages?.length ? pages.slice(0, 20).map((page) => make("button", { type: "button", onclick: () => choose(page.id) },
          make("b", { textContent: page.title }), make("small", { textContent: page.status ? `${page.path} – ${page.status}` : page.path })))
          : [make("p", { textContent: pages ? links.words.none : links.words.failed })]))
        this.onSize()
      }, WAIT)
    }
    else Object.assign(box, { type: "number", min: 1, onchange: () => Number(box.value) > 0 && choose(Number(box.value)) })
    show()
    this.names.push(show)
    const label = links.pagesUrl ? (several ? words.addPage : words.findPage) : words.pageNumber
    return group(several ? words.pages : words.onePage, [chosen, field(box, label), found, hint && make("small", { textContent: hint })].filter(Boolean))
  }
}

function make(tag, properties = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties)
  element.append(...children)
  return element
}

const labelled = (input, words) => make("label", { className: "site-form-choice-label" }, input, ` ${words}`)
const field = (input, label, hint) =>
  make("div", { className: "site-form-field" }, make("label", { htmlFor: input.id, textContent: label }), input, ...(hint ? [make("small", { textContent: hint })] : []))
const group = (label, children) =>
  make("fieldset", {}, ...(label ? [make("legend", { textContent: label })] : []), ...children)
