// The fields of a form in "Add from the site" (forms_plugin.js), and of a
// line in an outline (outline_form.js).
import { ORDERS, DETAIL_NAMES } from "radiant_ck_editor_filter/forms"

const WAIT = 250
const MANY = 12 // a list longer than this can be searched
let ids = 0
export const newId = (name) => `site-form-${++ids}-${name}`

// The choices of one form, as fields that change given and then say so.
export class FormFields {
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
    const { extension } = this.forms.more[this.name] || {}
    this.element.replaceChildren(...(extension ? this.extension(extension) : this[this.name]()).flat().filter(Boolean))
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

  // Who sees a frame. "Everybody except some groups" is offered only for a
  // frame that's so already.
  only() {
    const { words, given, forms } = this
    const groups = forms.lists.groups || [], grouped = /group$/.test(given.who)
    this.began ??= given.who
    const kinds = ["member", "not", ...(groups.length || grouped ? ["group"] : []), ...(this.began === "notgroup" ? ["notgroup"] : [])]
    return [
      this.choice("who", words.whoSees, kinds.map((one) => [one, words.whos[one]]), true),
      grouped && this.groupTicks(groups),
      this.ticks("others", words.everybodyElse, [["others", words.frame.different]]),
      given.had && make("small", { textContent: words.frame.takesOut })
    ]
  }

  // The site's groups, and any a tag names that aren't there now.
  groupTicks(groups) {
    const { words, given, forms } = this
    const isTicked = ([id, name]) => given.groups.some((one) => one === String(id) || one === name)
    const gone = given.groups.filter((one) => !forms.group(one)).map((one) => [one, forms.groupName(one), 0])
    const rows = [...gone, ...groups].map(([id, name, depth = 0]) => {
      const row = labelled(make("input", { type: "checkbox", checked: isTicked([id, name]), onchange: ({ target }) => {
        given.groups = [...given.groups.filter((one) => one !== String(id) && one !== name), ...(target.checked ? [String(id)] : [])]
        this.changed()
      } }), name)
      row.style.paddingLeft = `${depth * 1.25}em`
      return Object.assign(row, { words: name.toLowerCase() })
    })
    const list = make("div", { className: "site-form-long" }, ...rows)
    const search = groups.length > MANY && make("input", { type: "text", id: `site-form-${++ids}-search`, autocomplete: "off",
      oninput: ({ target }) => rows.forEach((row) => { row.hidden = !row.words.includes(target.value.trim().toLowerCase()) }) })
    return group(words.groupsLabel, [search && field(search, words.findGroup), list].filter(Boolean))
  }

  // Another extension's fields, in the order it gives them.
  extension({ fields, listOf, labels, note }) {
    const { words, given, name, forms } = this
    const used = forms.more[name].used(given)
    const shown = Object.entries(fields).filter(([key]) => used.has(key)).map(([key, { type, options, blank }]) => {
      const { label = key, hint, options: named = {}, blank: none = "" } = labels[key] || {}
      if (type === "number") return this.input(key, label, { type: "number", min: 1, max: 500 }, hint)
      if (options) {
        const all = Object.keys(options).map((one) => [one, named[one] ?? one])
        return type === "ticks" ? this.ticks(key, label, all, hint) : this[type === "menu" ? "menu" : "choice"](key, label, all, true)
      }
      const all = listOf(key).map(([id, text, depth = 0]) => [String(id), `${"\u00a0".repeat(depth * 3)}${text}`])
      const now = given[key] === "" ? "" : String(given[key])
      if (now && !all.some(([id]) => id === now)) all.unshift([now, words.gone.replace("%{value}", now)])
      return this.menu(key, label, [["", blank ? none : words.choose], ...all], false, hint)
    })
    return [...shown, note && make("small", { className: "site-form-note", textContent: note })]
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

  // One line of an outline (outline_form.js): its tag's own fields.
  line() {
    const { words, given } = this, { fields, labels, not, lists } = this.forms.lineFields
    const shown = Object.entries(fields).filter(([key]) => key in given).map(([key, { type, options, list, required }]) => {
      const { label = key, hint, options: named = {}, blank = "" } = labels[key] || {}, now = given[key]
      if (type === "page" || type === "pages") return this.page(key, hint, label)
      if (type === "number") return this.input(key, label, { type: "text", inputMode: "numeric" }, hint)
      if (type === "order") return this.menu(key, label, withNow(ORDERS.map((one, at) => [one, words.orders[at]]), now))
      if (options || list) {
        const all = options ? Object.keys(options).map((one) => [one, named[one] ?? one]) : lists(key).map(([id, text, depth = 0]) => [String(id), `${"\u00a0".repeat(depth * 3)}${text}`])
        return this.menu(key, label, withNow(required || type === "name" ? all : [["", blank || words.choose], ...all], now), false, hint)
      }
      return this.input(key, label, { type: "text" }, hint)
    })
    const { condition, yes, no } = not || {}
    return [...shown, not && this.menu("not", condition, [["", yes], ["not", no]])]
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

  ticks(key, label, options, hint) {
    const { given } = this, several = Array.isArray(given[key])
    return group(label, options.map(([value, words]) => labelled(make("input", {
      type: "checkbox", checked: several ? given[key].includes(value) : given[key],
      onchange: ({ target }) => {
        given[key] = several ? [...given[key].filter((one) => one !== value), ...(target.checked ? [value] : [])] : target.checked
        this.changed()
      }
    }), words)).concat(hint ? [make("small", { textContent: hint })] : []))
  }

  menu(key, label, options, redraws = false, hint) {
    const select = make("select", { id: `site-form-${++ids}-${key}`, name: `site-form-${ids}-${key}` },
      ...options.map(([value, words]) => make("option", { value, textContent: words })))
    select.value = this.given[key]
    select.onchange = () => { this.given[key] = select.value; if (redraws) this.redraw(key); this.changed() }
    return field(select, label, hint)
  }

  input(key, label, properties, hint) {
    const box = make("input", { ...properties, id: `site-form-${++ids}-${key}`, value: this.given[key] })
    box.oninput = () => {
      this.given[key] = properties.inputMode === "numeric" ? box.value.replace(/\D/g, "") : properties.type === "number" ? Math.max(0, Math.floor(Number(box.value)) || 0) : this.name === "line" && key === "words" ? box.value : box.value.replace(/["<>]/g, "").trim()
      this.changed()
    }
    return field(box, label, hint)
  }

  // One page, or several, found by title. Without a page search, by number.
  page(key, hint, legend) {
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
    return group(legend || (several ? words.pages : words.onePage), [chosen, field(box, label), found, hint && make("small", { textContent: hint })].filter(Boolean))
  }
}

export function make(tag, properties = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties)
  element.append(...children)
  return element
}

export const labelled = (input, words) => make("label", { className: "site-form-choice-label" }, input, ` ${words}`)
export const field = (input, label, hint) =>
  make("div", { className: "site-form-field" }, make("label", { htmlFor: input.id, textContent: label }), input, ...(hint ? [make("small", { textContent: hint })] : []))
export const group = (label, children) =>
  make("fieldset", {}, ...(label ? [make("legend", { textContent: label })] : []), ...children)

// A menu's options, with what's written now if it isn't one of them.
const withNow = (options, now) => options.some(([one]) => one === String(now ?? "")) ? options : [[String(now), String(now)], ...options]
