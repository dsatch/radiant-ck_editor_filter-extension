// "Add from the site": a menu of what a page can show from the rest of the
// site, such as a list of pages, for people who don't know Radius. Each has
// a short form, which writes ordinary Radius tags (forms.js). In the text
// it's a card saying what visitors will see, or a label in a sentence, and
// opening one gives its form back. Tags already in a text are shown the same
// way where a form would write them just so.
//
// The site's part (config siteForms): words, tags (the ones the forms may
// need, that the site has), snippets, by name, and other extensions' forms
// with the lists they choose from (extension_forms.js). Without words there's
// no menu, and tags are shown as they're written: that's so for messages. The
// pages come from the link form's search (links_plugin.js), and the tags to
// search from Radiant's own list (tagsUrl).
import {
  Plugin, Command, View, ButtonView, ListView, ListItemView, ListItemGroupView, ModelLiveRange, createDropdown
} from "ckeditor5"
import { FORMS, known, say } from "radiant_ck_editor_filter/forms"
import { extensionForm, isBlock } from "radiant_ck_editor_filter/extension_forms"
import { FormFields, make, field, newId } from "radiant_ck_editor_filter/form_fields"
import { SiteOutline } from "radiant_ck_editor_filter/outline_form"
import { frameOf, frameTag } from "radiant_ck_editor_filter/radius"
import { RadiusTags } from "radiant_ck_editor_filter/radius_plugin"
import { SiteFrames } from "radiant_ck_editor_filter/frames_plugin"
import { SiteLinks } from "radiant_ck_editor_filter/links_plugin"

const MENU = { pages: ["list", "text", "detail", "around"], reused: ["snippet"], who: ["only"], people: [], files: [], extensions: [], other: ["outline", "find", "code"] }
const NEEDS = { only: "if_member" }

export class SiteForms extends Plugin {
  static get requires() { return [RadiusTags, SiteFrames, SiteLinks] }

  init() {
    const { words, tags = [], snippets = [], extensions = [], lists = {}, tagsUrl, outline, previewUrl } = this.editor.config.get("siteForms") || {}
    if (!words) return
    Object.assign(this, { words: { ...words, forms: { ...words.forms } }, tags: new Set(tags), snippets, lists, tagsUrl, looking: new Set(), groups: {} })
    this.more = {}
    for (const { name, group, ...given } of extensions) {
      try {
        this.more[name] = extensionForm(given, lists, words)
      } catch (error) {
        console.warn(`CKEditor: the form ${name} couldn't be read`, error)
        continue
      }
      this.words.forms[name] = given.words
      const place = MENU[group] ? group : "extensions"
      this.groups[place] = [...(this.groups[place] || []), name]
    }
    this.forms = { ...FORMS, ...this.more }
    this.framed = this.tags.has(NEEDS.only)
    this.radius = this.editor.plugins.get(RadiusTags)
    this.links = this.editor.plugins.get(SiteLinks)
    this.frames = this.editor.plugins.get(SiteFrames)
    if (outline) this.outline = new SiteOutline(this, outline, previewUrl)
    this.radius.forms = this.frames.forms = this
    this.menu()
  }

  // What radius.js asks of each part of a text.
  recognise = (code, inside, alone) => {
    const found = known(code, this.words.page, inside, this.more)
    if (found) return this.isBlock(found.name, found.values) && (alone || isBlock(code)) ? "box" : "line"
    if (!this.outline?.read(code)) return null
    return alone || isBlock(code) ? "box" : "line"
  }

  isBlock(name, values) {
    const { block } = this.forms[name]
    return typeof block === "function" ? block(values) : Boolean(block)
  }

  say(name, values) {
    return this.more[name]?.say(values) ?? say(name, values, this.words, (id) => this.title(id))
  }

  codeOf(element) {
    return element.getAttribute(element.is("element", "radiusTag") ? "tag" : "html")
  }

  knownIn(element) { return this.knownAs(this.codeOf(element), element) }

  // The form that would write this code where element is, or on the page.
  knownAs(code, element = null) {
    return known(code, this.words.page, Boolean(element) && this.radius.scan(element.root).away.has(element), this.more)
  }

  // What to show for a tag or box, if it's a form's work.
  shown(element) {
    const found = this.knownIn(element)
    if (!found) return this.outline?.shown(this.codeOf(element), element) || null
    const { name, values } = found
    return { name: this.words.forms[name].name, about: this.say(name, values), short: name === "detail" || (this.more[name] && !this.isBlock(name, values)) }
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
    const { editor } = this, { words } = this
    const command = new AddCommand(editor)
    editor.commands.add("siteForms", command)
    editor.ui.componentFactory.add("siteForms", (locale) => {
      const dropdown = createDropdown(locale)
      dropdown.buttonView.set({ label: words.button, withText: true, class: "site-forms-button" })
      dropdown.bind("isEnabled").to(command, "isEnabled")
      // The menu is as tall as the bigger space, over or under the button.
      dropdown.on("change:isOpen", (_event, _name, open) => {
        const { top, bottom } = dropdown.buttonView.element.getBoundingClientRect()
        const room = Math.max(top, window.innerHeight - bottom) - 16
        if (open) dropdown.panelView.element.style.maxHeight = `${Math.min(Math.max(room, 160), 640)}px`
      }, { priority: "highest" })
      dropdown.once("change:isOpen", () => {
        const list = new ListView(locale)
        list.ariaLabel = words.button
        for (const [group, ours] of Object.entries(MENU)) {
          const title = (name) => words.forms[name].name
          const theirs = [...(this.groups[group] || [])].sort((a, b) => title(a).localeCompare(title(b)))
          const needs = (name) => NEEDS[name] || FORMS[name]?.needs
          const rows = [...ours.filter((name) => (!needs(name) || this.tags.has(needs(name))) && (name !== "find" || this.tagsUrl) && (name !== "outline" || this.outline)), ...theirs]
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
    const own = { code: () => this.radius.code({ after: true }), only: () => this.frame(), find: () => this.find(), outline: () => this.outline.open() }
    button.on("execute", () => own[name] ? own[name]() : this.form(name))
    item.children.add(button)
    return item
  }

  // Opens the form a tag or box was made with. False if there isn't one.
  open(element) {
    const found = this.knownIn(element)
    if (found) this.form(found.name, found.values, element)
    return Boolean(found) || Boolean(this.outline?.open(element))
  }

  // A form, for something new or in place of element.
  form(name, values = this.forms[name].start, element = null) {
    const { editor, words, radius } = this, form = this.forms[name]
    const { model } = editor
    const place = ModelLiveRange.fromRange(model.document.selection.getFirstRange())
    const given = structuredClone(values)
    const write = () => form.write(given, words.page)
    const inline = () => name === "detail" || (name in this.more && !this.isBlock(name, given))
    // What's there now, as its form would write it: the values may be new.
    const now = element && this.knownIn(element)
    const began = element && (now ? now.form.write(now.values, words.page) : this.codeOf(element))
    const gone = () => element && !element.root.rootName
    const fields = new FormFields(this, name, given, () => told())
    const content = new View(editor.locale)
    const warning = form.extension?.warning && make("p", { className: "site-form-warning", textContent: form.extension.warning })
    const said = make("p", { className: "site-form-said" }), wrong = make("p", { className: "site-form-wrong" })
    wrong.setAttribute("role", "alert")
    const wrote = make("pre"), codes = make("details", {}, make("summary", { textContent: words.writes }), wrote)
    content.setTemplate({ tag: "div", attributes: { class: ["ck", "radius-change", "site-form"] }, children: [fields.element, ...(warning ? [warning] : []), said, codes, wrong] })
    content.focus = () => fields.focus()
    const told = () => {
      const missing = form.missing?.(given)
      if (warning) warning.hidden = !form.warns(given)
      said.hidden = codes.hidden = Boolean(missing)
      if (missing) return
      wrong.textContent = ""
      said.replaceChildren(make("b", { textContent: words.onPage }), ` ${this.say(name, given)}`)
      wrote.textContent = element && !gone() ? radius.whole(element, write()) : write()
    }
    this.renamed = () => { fields.renamed(); told() }
    told()
    const finish = () => {
      const missing = form.missing?.(given)
      if (missing) return void (wrong.textContent = missing.label ? words.neededField.replace("%{label}", missing.label) : words.needed[missing])
      const code = write()
      if (gone() || code === began) return true
      model.change((writer) => {
        if (element) return this.replace(writer, element, code, inline())
        if (place.root.rootName !== "$graveyard") writer.setSelection(place.toRange())
        radius.add(code, { inline: inline() })
      })
      return true
    }
    radius.box({
      title: element ? words.change.replace("%{name}", words.forms[name].name) : words.forms[name].name,
      content, save: element ? radius.words.save : radius.words.insertButton, finish,
      others: [
        ...(this.outline ? [{ label: words.outline.more, run: () => form.missing?.(given) ? finish() : this.asOutline(write(), element, place.toRange(), wrong) }] : []),
        { label: words.editCode, run: () => form.missing?.(given) ? finish() : this.asCode(write(), element, place.toRange(), inline()) },
        ...(element ? [{ label: words.remove, run: () => { if (!gone()) radius.removeWhole(element); return true } }] : [])
      ],
      closed: () => { this.renamed = null; fields.stop(); place.detach() }
    })
    fields.onSize = () => editor.plugins.get("Dialog").view?.updatePosition()
  }

  // Puts a form's new code in the same place. What was a label in a sentence
  // and now has several lines goes after its paragraph, and the other way.
  replace(writer, element, code, inline) {
    const isTag = element.is("element", "radiusTag")
    if (isTag ? !isBlock(code) : !inline) return writer.setAttribute(isTag ? "tag" : "html", code, element)
    writer.setSelection(element, "after")
    this.radius.add(code, { inline })
    this.radius.removeWhole(element)
  }

  // Who a frame's for, in words.
  who(tag) {
    const { others, groups } = frameOf(tag), { who, or } = this.words
    if (!groups) return others ? who.not : who.member
    const names = this.named(groups).map((one) => this.groupName(one))
    const all = names.length < 2 ? names.join("") : or.replace("%{first}", names.slice(0, -1).join(", ")).replace("%{last}", names.at(-1))
    return (others ? who.notgroup : who.group).replace("%{groups}", () => all)
  }

  // The groups a tag names, by id or name. A name can have a comma in it.
  named(groups) {
    const whole = groups.trim()
    return this.group(whole) ? [whole] : whole.split(",").map((one) => one.trim()).filter(Boolean)
  }
  group(one) { return (this.lists.groups || []).find(([id, name]) => String(id) === one || name === one) }
  groupName(one) { return this.group(one)?.[1] ?? this.words.gone.replace("%{value}", () => one) }

  // The form for a frame: round what's chosen, or to change one there is.
  frame(element = null) {
    const { editor, words, frames, radius } = this
    const { first, second } = element ? frames.pair(element) : {}
    const now = element && frameOf(first.getAttribute("tag"))
    const given = { who: now ? (now.groups ? (now.others ? "notgroup" : "group") : now.others ? "not" : "member") : "member",
      groups: now ? this.named(now.groups) : [], others: Boolean(second), had: Boolean(second) }
    const began = element && first.getAttribute("tag")
    const write = () => {
      const groups = /group$/.test(given.who) ? given.groups.join(", ") : ""
      return frameTag({ others: given.who.startsWith("not"), groups })
    }
    const place = ModelLiveRange.fromRange(editor.model.document.selection.getFirstRange())
    const gone = () => element && !first.root.rootName
    const fields = new FormFields(this, "only", given, () => told())
    const wrong = make("p", { className: "site-form-wrong" })
    wrong.setAttribute("role", "alert")
    const content = new View(editor.locale)
    content.setTemplate({ tag: "div", attributes: { class: ["ck", "radius-change", "site-form"] },
      children: [fields.element, make("p", { className: "site-form-warning", textContent: words.frame.note }), wrong] })
    content.focus = () => fields.focus()
    const told = () => { wrong.textContent = "" }
    const finish = () => {
      if (/group$/.test(given.who) && !given.groups.length) return void (wrong.textContent = words.needed.group)
      if (gone()) return true
      const tag = given.groups.length && began && given.groups.join() === this.named(now.groups).join() && frameOf(write()).others === now.others ? began : write()
      if (element) {
        if (tag !== began || given.others !== Boolean(second)) frames.alter(first, tag, given)
      } else editor.model.change((writer) => {
        if (place.root.rootName !== "$graveyard") writer.setSelection(place.toRange())
        frames.add(tag, given)
      })
      return true
    }
    radius.box({
      title: element ? words.change.replace("%{name}", words.forms.only.name) : words.forms.only.name,
      content, save: element ? radius.words.save : radius.words.insertButton, finish,
      others: element ? [{ label: words.frame.remove, run: () => { if (!gone()) frames.takeOff(first); return true } }] : [],
      closed: () => { fields.stop(); place.detach() }
    })
    fields.onSize = () => editor.plugins.get("Dialog").view?.updatePosition()
  }

  // A search of every tag the page has, from Radiant's own list. Its example
  // opens as code, to be finished by hand.
  async find() {
    const { editor, words, radius } = this
    const place = ModelLiveRange.fromRange(editor.model.document.selection.getFirstRange())
    const box = make("input", { type: "text", id: newId("find"), autocomplete: "off" })
    const found = make("div", { className: "site-form-found site-form-tags" }), about = make("p", { className: "site-form-count", textContent: words.tags.looking })
    about.setAttribute("role", "status")
    const content = new View(editor.locale)
    content.setTemplate({ tag: "div", attributes: { class: ["ck", "radius-change", "site-form"] }, children: [field(box, words.tags.search), about, found] })
    content.focus = () => box.focus()
    let chosen = null, tags = []
    const write = (range) => {
      editor.plugins.get("Dialog").hide()
      this.asCode(chosen.example, null, range, !isBlock(chosen.example))
    }
    const show = () => {
      const wanted = box.value.toLowerCase().replace(/^<?r:/, "").split(/\s+/).filter(Boolean)
      // Those with the words in their name first.
      const all = tags.filter(({ words: its }) => wanted.every((one) => its.includes(one)))
        .sort((a, b) => wanted.every((one) => b.name.includes(one)) - wanted.every((one) => a.name.includes(one)))
      about.textContent = all.length ? words.tags.count.replace("%{count}", all.length) : words.tags.none
      found.replaceChildren(...all.slice(0, 60).map((tag) => make("button", { type: "button", onclick: () => { chosen = tag; write(place.toRange()) } },
        make("b", { textContent: `r:${tag.name}` }), make("small", { textContent: tag.about }))))
    }
    box.oninput = show
    box.onkeydown = (event) => {
      if (event.key !== "Escape") event.stopPropagation()
      if (event.key !== "Enter" || event.isComposing) return
      event.preventDefault()
      found.querySelector("button")?.focus()
    }
    found.onkeydown = (event) => { if (event.key !== "Escape") event.stopPropagation() }
    radius.box({ title: words.forms.find.name, content, finish: null, closed: () => place.detach() })
    try {
      tags = await this.allTags()
      show()
    } catch {
      about.textContent = words.tags.failed
    }
    editor.plugins.get("Dialog").view?.updatePosition()
  }

  async allTags() {
    if (this.everyTag) return this.everyTag
    const kind = document.querySelector('[name="page[class_name]"]')?.value
    const url = new URL(this.tagsUrl, location.href)
    if (kind) url.searchParams.set("class_name", kind)
    const response = await fetch(url, { headers: { Accept: "text/html" }, credentials: "same-origin" })
    if (!response.ok) throw new Error(response.status)
    return this.everyTag = tagsIn(new DOMParser().parseFromString(await response.text(), "text/html"))
  }

  // The form's tags as an outline, to add to them or put things round them.
  asOutline(code, element, range, wrong) {
    const { editor, words } = this
    if (!this.outline.treeOf(code)) return void (wrong.textContent = words.outline.noOutline)
    editor.plugins.get("Dialog").hide()
    if (!element && range.root.rootName !== "$graveyard") editor.model.change((writer) => writer.setSelection(range))
    this.outline.open(element, code)
  }

  // The form's code to be changed by hand. What a form can't show again is
  // left in the text as code.
  asCode(code, element, range, inline) {
    const { editor, radius } = this
    editor.plugins.get("Dialog").hide()
    if (element) return void (element.root.rootName && radius.open(element, code))
    radius.ask({
      title: radius.words.code, value: code, rows: 14, save: radius.words.insertButton,
      done: (text) => editor.model.change((writer) => {
        if (!text || range.root.rootName === "$graveyard") return
        writer.setSelection(range)
        radius.add(text, { inline: inline && !isBlock(text) })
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

// Radiant's list of tags: each one's name, what it's for in a few words, and
// its first example.
function tagsIn(page) {
  return [...page.querySelectorAll(".tag_description")].map((one) => {
    const name = one.querySelector("h4")?.textContent.match(/r:([^\s\/>]+)/)?.[1]
    const text = (found) => (found?.textContent || "").replace(/\s+/g, " ").trim()
    const about = text(one.querySelector("h4 + div > p")), all = text(one.querySelector("h4 + div"))
    const example = one.querySelector("pre")?.textContent.trim().replace(/^ {2,}(?=\S)/gm, "  ") || `<r:${name} />`
    return { name, about: about.length > 160 ? `${about.slice(0, 157).replace(/[.,;:]?\s+\S*$/, "")}…` : about, example, words: `${name} ${all}`.toLowerCase() }
  }).filter(({ name }) => name)
}
