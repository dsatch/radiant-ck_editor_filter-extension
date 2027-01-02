// Shows Radius tags in the editor: each as a solid label, and what CKEditor
// would change as a box of code (radius.js says which). Both move, copy and
// delete whole, so neither can be spoilt by the editor's buttons. A double
// click, Enter, or a box's Edit button opens it to be changed. A button puts
// new code in, and opens what's selected as one piece of code. Tags round
// whole blocks that say who sees them are a frame, with the text inside
// edited as usual (frames_plugin.js).
import {
  Plugin, Command, Dialog, View, ButtonView, IconCode, ModelLiveRange, toWidget, viewToModelPositionOutsideModelElement, viewToPlainText
} from "ckeditor5"
import { markForEditor, restoreRadiusTags, changes, boxed, pairOf } from "radiant_ck_editor_filter/radius"
import { surroundings, codeRound } from "radiant_ck_editor_filter/surroundings"

export const OURS = "application/x-radiant-ckeditor"
const COPIED = "radiant-ckeditor-copied" // the last copy from an editor, in this browser
const sameWords = (one, other) => one.replace(/\s+/g, " ").trim() === other.replace(/\s+/g, " ").trim()
const escaped = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;")
const BLOCK = /<(?:address|article|aside|blockquote|caption|dd|div|dl|dt|fieldset|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul)\b/i
const ELEMENTS = [
  { model: "radiusTag", attribute: "tag", view: "radius-tag", data: "data-tag" },
  { model: "radiusBox", attribute: "html", view: "radius-box", data: "data-html" }
]

export class RadiusTags extends Plugin {
  static get requires() { return [Dialog] }

  init() {
    this.away = new WeakMap()
    this.words = this.editor.config.get("radius.words") || {}
    this.schema()
    this.convert()
    this.text()
    this.clipboard()
    this.editing()
    this.button()
    // A form's tag moved into or out of an r:find means something else.
    this.listenTo(this.editor.model.document, "change:data", () => {
      const { away } = this.scan()
      if (this.forms) this.refresh((element) => this.away.has(element) && this.away.get(element) !== away.has(element))
    })
  }

  // The tag or box that's selected, if one is.
  get selected() {
    const element = this.editor.model.document.selection.getSelectedElement()
    return ELEMENTS.some(({ model }) => element?.is("element", model)) ? element : null
  }

  get domConverters() {
    const { data, editing } = this.editor
    return [data.htmlProcessor.domConverter, editing.view.domConverter]
  }

  schema() {
    const { schema } = this.editor.model
    schema.register("radiusTag", { inheritAllFrom: "$inlineObject", allowAttributes: ["tag", "alone"], allowAttributesOf: "$text" })
    schema.register("radiusBox", { inheritAllFrom: "$blockObject", allowAttributes: ["html"] })
  }

  convert() {
    const { editor } = this
    for (const converter of this.domConverters) {
      converter.inlineObjectElements.push("radius-tag")
      converter.blockElements.push("radius-box")
    }
    for (const { model, attribute, view, data } of ELEMENTS) {
      editor.conversion.for("upcast").elementToElement({
        view: { name: view },
        model: (element, { writer }) => writer.createElement(model, {
          [attribute]: decodeURIComponent(element.getAttribute(data) || ""),
          ...(element.hasAttribute("data-alone") && { alone: true })
        }),
        converterPriority: "highest"
      })
      editor.conversion.for("dataDowncast").elementToElement({
        model: { name: model, attributes: [attribute] },
        view: (element, { writer }) => writer.createEmptyElement(view, {
          [data]: encodeURIComponent(element.getAttribute(attribute)),
          ...(element.getAttribute("alone") && { "data-alone": "1" })
        })
      })
    }
    editor.conversion.for("editingDowncast").elementToElement({
      model: { name: "radiusTag", attributes: ["tag", "alone"] },
      view: (element, { writer }) => {
        const tag = element.getAttribute("tag")
        const card = this.card(element)
        if (card) return this.cardView(element, card, writer)
        const shown = writer.createContainerElement("span", { class: "radius-tag", title: this.words.change })
        writer.insert(writer.createPositionAt(shown, 0), writer.createText(tag))
        return toWidget(shown, writer, { label: tag })
      }
    })
    editor.conversion.for("editingDowncast").elementToElement({
      model: { name: "radiusBox", attributes: ["html"] },
      view: (element, { writer }) => {
        const html = element.getAttribute("html")
        const card = this.card(element)
        if (card) return this.cardView(element, card, writer)
        const shown = writer.createContainerElement("div", { class: "radius-box" })
        const inside = writer.createRawElement("div", {}, (dom) => {
          const about = document.createElement("p"), code = document.createElement("pre"), button = document.createElement("button")
          about.textContent = this.words.box
          Object.assign(button, { type: "button", textContent: this.words.edit })
          button.addEventListener("click", () => this.change(element))
          about.append(" ", button)
          code.textContent = html
          dom.replaceChildren(about, code)
        })
        writer.insert(writer.createPositionAt(shown, 0), inside)
        return toWidget(shown, writer, { label: this.words.box })
      }
    })
    editor.editing.mapper.on("viewToModelPosition",
      viewToModelPositionOutsideModelElement(editor.model, (element) => element.hasClass("radius-tag")))
  }

  // What a form says of a tag or box, if it's one's work (forms_plugin.js).
  card(element) {
    this.away.set(element, this.scan(element.root).away.has(element))
    return this.forms?.shown(element)
  }

  // A card where it stands on its own, or a label in a sentence.
  cardView(element, { name, about, short }, writer) {
    const isBox = element.is("element", "radiusBox")
    const own = isBox || (element.getAttribute("alone") && !short)
    const words = short ? about : `${name}: ${about}`
    const shown = writer.createContainerElement(isBox ? "div" : "span", {
      class: `${isBox ? "radius-box" : "radius-tag"} ${own ? "site-card" : "site-label"}`, title: this.words.changeCard
    })
    const inside = own ? writer.createRawElement(isBox ? "div" : "span", { class: "site-card-inside" }, (dom) => {
      const button = document.createElement("button")
      Object.assign(button, { type: "button", textContent: this.words.changeButton, ariaLabel: `${this.words.changeButton}: ${words}` })
      button.addEventListener("click", () => this.change(element))
      const title = document.createElement("strong"), text = document.createElement("span")
      title.textContent = name
      text.textContent = about
      dom.replaceChildren(title, text, button)
    }) : writer.createText(words)
    writer.insert(writer.createPositionAt(shown, 0), inside)
    return toWidget(shown, writer, { label: words })
  }

  // A text goes in marked, and comes out as it was written. Once in, it's
  // checked again: the editor tidies a whole text more than a part of one.
  text() {
    const { data } = this.editor
    const processor = data.processor
    const toView = this.toView = processor.toView.bind(processor)
    const toData = this.toData = processor.toData.bind(processor)
    const roundTrip = (marked) => toData(data.toView(data.toModel(toView(marked), "$root")))
    this.mark = (html) => markForEditor(html, roundTrip, this.forms?.recognise, this.forms?.framed)
    processor.toView = (html) => toView(this.mark(html))
    processor.toData = (fragment) => restoreRadiusTags(toData(fragment))

    const check = (given) => {
      const html = typeof given === "string" ? given : given?.main
      if (typeof html !== "string" || !changes(html, data.get())) return
      const { model } = this.editor
      model.change((writer) => {
        const root = model.document.getRoot()
        writer.remove(writer.createRangeIn(root))
        writer.insert(data.toModel(toView(boxed(html)), "$root"), root, 0)
      })
    }
    this.listenTo(data, "init", (_event, [given]) => check(given), { priority: "lowest" })
    this.listenTo(data, "set", (_event, [given]) => check(given), { priority: "lowest" })
  }

  // What's copied or dragged from an editor of ours comes as it was there.
  // The rest is paste_plugin.js's.
  clipboard() {
    const { document } = this.editor.editing.view
    this.listenTo(document, "clipboardOutput", (_event, { content, dataTransfer }) => {
      if (content.isEmpty) return
      const html = this.toData(content)
      dataTransfer.setData(OURS, html)
      const words = html.replace(/<radius-(?:tag|box)[^>]* data-(?:tag|html)="([^"]*)"[^>]*><\/radius-(?:tag|box)>/g,
        (_element, text) => `<span>${escaped(decodeURIComponent(text))}</span>`)
      const plain = viewToPlainText(this.editor.data.htmlProcessor.domConverter, this.toView(words))
      dataTransfer.setData("text/plain", plain)
      try { localStorage.setItem(COPIED, JSON.stringify({ html, text: plain })) } catch { /* no room, or not allowed */ }
    }, { priority: "lowest" })

    this.listenTo(document, "clipboardInput", (_event, data) => {
      const ours = data.dataTransfer.getData(OURS)
      if (ours) data.content = this.toView(ours)
    }, { priority: "high" })
  }

  // The editor's own copy of some words, which a button can't get from the
  // clipboard. Undefined if they were copied elsewhere since.
  copied(text) {
    try {
      const last = JSON.parse(localStorage.getItem(COPIED))
      if (text.trim() && last && sameWords(text, last.text)) return last.html
    } catch { /* not allowed */ }
  }

  editing() {
    const { document } = this.editor.editing.view
    const open = (event, data) => {
      const { selected } = this
      if (!selected || this.editor.isReadOnly) return
      this.change(selected)
      data.preventDefault()
      event.stop()
    }
    this.editor.ui.once("ready", () => {
      this.editor.editing.view.getDomRoot()?.addEventListener("dblclick", (event) => {
        const { selected } = this
        if (selected && event.target.closest(".radius-tag, .radius-box") && !this.editor.isReadOnly) this.change(selected)
      })
    })
    this.listenTo(document, "enter", open, { context: "$capture", priority: "highest" }) // ahead of CKEditor's new line after a box

    // Dragging one tag of a pair away from the other would break them both.
    this.listenTo(document, "dragstart", (event, data) => {
      const shown = data.target?.findAncestor({ classes: "radius-tag" }, { includeSelf: true })
      const tag = shown && this.selected
      if (!tag?.is("element", "radiusTag") || !this.partner(tag)) return
      data.preventDefault()
      event.stop()
    }, { priority: "highest" })

    // A code block holds words alone, so tags in it become words, to be read.
    this.listenTo(this.editor.commands.get("codeBlock"), "execute", () => {
      const { model } = this.editor
      model.change((writer) => {
        const blocks = [...model.document.selection.getSelectedBlocks()]
        for (const tag of blocks.flatMap((block) => [...block.getChildren()]).filter((one) => one.is("element", "radiusTag"))) {
          writer.insertText(tag.getAttribute("tag"), tag, "before")
          writer.remove(tag)
        }
      })
    }, { priority: "highest" })
  }

  // The button for code: it puts Radius tags and HTML in at the cursor, or
  // opens whatever is selected as one piece of code. CKEditor 4's "Paste as
  // code" button did the first.
  button() {
    const { editor, words } = this
    const command = new CodeCommand(editor)
    editor.commands.add("siteCode", command)
    editor.ui.componentFactory.add("siteCode", (locale) => {
      const button = new ButtonView(locale)
      button.set({ icon: IconCode, tooltip: true })
      button.bind("label").to(command, "value", (value) => value ? words.editSelected : words.insert)
      button.bind("isEnabled").to(command, "isEnabled")
      button.on("execute", () => this.code())
      return button
    })
  }

  // Which tags make a pair, which tags and boxes are inside a pair that goes
  // to another page, such as r:find, and the pairs round each.
  scan(root = this.editor.model.document.getRoot()) {
    const { version } = this.editor.model.document
    if (this.scanned?.root === root && this.scanned.version === version) return this.scanned
    const partners = new Map(), away = new Set(), around = new Map(), open = []
    for (const one of this.editor.model.createRangeIn(root).getItems()) {
      if (!ELEMENTS.some(({ model }) => one.is("element", model))) continue
      if (open.some((other) => other.away)) away.add(one)
      if (open.length) around.set(one, open.map(({ tag }) => tag.getAttribute("tag")))
      const pair = one.is("element", "radiusTag") && pairOf(one.getAttribute("tag"))
      if (!pair) continue
      if (!pair.closing) {
        open.push({ ...pair, tag: one })
        continue
      }
      const at = open.findLastIndex(({ name }) => name === pair.name)
      if (at < 0) continue
      partners.set(one, open[at].tag).set(open[at].tag, one)
      open.length = at
      if (!open.some((other) => other.away)) away.delete(one)
    }
    return this.scanned = { root, version, partners, away, around }
  }

  // The other tag of an opening or closing one's pair, if it has one.
  partner(tag) {
    return this.scan(tag.root).partners.get(tag) || null
  }

  // Shows some of the tags and boxes afresh.
  refresh(which) {
    const { model, editing } = this.editor
    const items = [...model.createRangeIn(model.document.getRoot()).getItems()]
    for (const one of items.filter((item) => ELEMENTS.some((kind) => item.is("element", kind.model)) && which(item))) editing.reconvertItem(one)
  }

  // What the button opens: the words and tags selected in one paragraph, or
  // whole blocks when the selection goes from one to another, so nothing
  // round them is left out. One tag of a pair opens all of it.
  get chosen() {
    const { model } = this.editor
    const { selected } = this
    const pair = selected?.is("element", "radiusTag") && this.partner(selected)
    const [first, last] = pair ? [selected, pair].sort((a, b) => a.isBefore(b) ? -1 : 1) : []
    const range = pair ? model.createRange(model.createPositionBefore(first), model.createPositionAfter(last))
      : model.document.selection.getFirstRange()
    if (range.start.parent === range.end.parent && model.schema.checkChild(range.start.parent, "$text")) return { range }
    return { blocks: true, range: this.blocks(range) }
  }

  // The whole blocks a range is in.
  blocks(range = this.editor.model.document.selection.getFirstRange()) {
    const { model } = this.editor
    const holds = (parent, name) => model.schema.checkChild(parent, name)
    let common = range.getCommonAncestor()
    while (common.parent && !holds(common, "paragraph")) common = common.parent
    const depth = common.getPath().length
    const from = range.start.path[depth]
    let to = range.end.path[depth]
    // Ending at the very start of a block, such as after a triple click, doesn't include it.
    if (range.end.path.length > depth + 1 && (range.end.path.slice(depth + 1).some((at) => at > 0) || to === from)) to++
    return model.createRange(model.createPositionAt(common, from), model.createPositionAt(common, to))
  }

  // The chosen part as it would be saved, with a line for each block. The
  // spaces beside words aren't shown, and put() keeps them.
  get selectedCode() {
    const { model, data } = this.editor
    if (model.document.selection.isCollapsed) return ""
    const { range, blocks } = this.chosen
    const html = data.stringify(model.getSelectedContent(model.createSelection(range)))
    return blocks ? html.replace(/(<\/(?:p|h[1-6]|ul|ol|li|table|thead|tbody|tr|div|blockquote|figure)>)(?=<(?!\/?r:))/g, "$1\n")
      : html.replace(/^(?:\s|&nbsp;)+|(?:\s|&nbsp;)+$/g, "")
  }

  code({ after = false } = {}) {
    const { editor, words, selected } = this
    const { model } = editor
    if (selected && !after && !this.partner(selected)) return this.open(selected)
    if (after) model.change((writer) => writer.setSelection(model.document.selection.getLastPosition()))
    const given = this.selectedCode
    // The selection moves while the box is open, so its place is kept.
    const place = ModelLiveRange.fromRange(model.document.selection.getFirstRange())
    this.ask({
      title: given ? words.editSelected : words.insert, value: given, label: words.code, rows: 14, save: given ? words.save : words.insertButton,
      done: (text) => model.change((writer) => {
        if (place.root.rootName !== "$graveyard") writer.setSelection(place.toRange())
        if (text === given.trim()) return
        writer.setSelection(this.chosen.range)
        if (text) return this.put(text)
        const ends = [...this.chosen.range.getItems()].filter((item) => item.is("$textProxy"))
        const spaced = ends.some(({ data }) => /^[ \u00a0]|[ \u00a0]$/.test(data)) && !this.chosen.blocks
        model.deleteContent(model.document.selection)
        if (spaced) writer.insertText(" ", model.document.selection.focus)
      }),
      closed: () => place.detach()
    })
  }

  // Adds something new: a label where the cursor is, or else after the block
  // it's in, in place of an empty one.
  add(text, { inline }) {
    const { model } = this.editor
    model.change((writer) => {
      const at = model.document.selection.getLastPosition()
      const holds = (parent) => model.schema.checkChild(parent, "paragraph")
      if (inline && !holds(at.parent)) {
        writer.setSelection(at)
        return this.put(text, { alone: false })
      }
      let place = at, block = null
      if (!holds(at.parent)) {
        block = at.parent
        while (block.parent && !holds(block.parent)) block = block.parent
        place = writer.createPositionAfter(block)
      }
      this.putAt(writer, this.read(inline ? `<p>${text}</p>` : text), place)
      if (block?.is("element", "paragraph") && block.isEmpty) writer.remove(block)
    })
  }

  // Takes a tag or box out, and its paragraph if there's nothing else in it.
  removeWhole(element) {
    this.editor.model.change((writer) => {
      const { parent } = element
      const only = parent.is("element", "paragraph") && parent.childCount === 1 && parent.parent.childCount > 1
      writer.remove(only ? parent : element)
    })
  }

  // Puts code in place of what's chosen, or at the cursor.
  put(text, given = {}) {
    const { model } = this.editor
    const { range, blocks } = this.chosen
    const items = [...range.getItems()]
    const isTag = (item) => item.is("element", "radiusTag")
    const tags = items.filter(isTag)
    // Whether the tags put in stand between blocks, or in a paragraph.
    const alone = given.alone ?? (!text.replace(/<\/?r:[^>]*>/g, "").trim() &&
      (tags.length ? tags.some((tag) => tag.getAttribute("alone")) : range.start.parent.isEmpty))
    const inside = !blocks && !BLOCK.test(text) && this.line(text)
    model.change((writer) => {
      if (blocks) {
        const content = this.read(text), { start } = range
        writer.remove(range)
        return this.putAt(writer, content, start)
      }
      if (!inside) return this.putBlocks(writer, this.read(text))
      // The spaces at each end, which going into the editor drops, are kept.
      const line = writer.createDocumentFragment()
      const space = (item, pattern) => (item?.data || "").match(pattern)?.[0] || ""
      const START = /^[ \u00a0]+/, END = /[ \u00a0]+$/
      if (!space(inside.getChild(0), START)) writer.insertText(space(items[0], START), line, "end")
      const spaced = space(inside.getChild(inside.childCount - 1), END)
      for (const child of [...inside.getChildren()]) {
        if (alone && isTag(child)) writer.setAttribute("alone", true, child)
        writer.append(child, line)
      }
      if (!spaced) writer.insertText(space(items.at(-1), END), line, "end")
      writer.setSelection(model.insertContent(line).end)
    })
  }

  // Headings, lists and the like go between paragraphs: one is split when the
  // cursor is inside it, and an empty one makes way.
  putBlocks(writer, content) {
    const { model } = this.editor
    const { selection } = model.document
    if (!selection.isCollapsed) model.deleteContent(selection)
    const at = selection.focus, block = at.parent
    if (!block.parent || !model.schema.checkChild(block.parent, "paragraph")) return model.insertContent(content)
    const start = at.isAtStart ? writer.createPositionBefore(block)
      : at.isAtEnd ? writer.createPositionAfter(block) : writer.split(at).position
    if (block.isEmpty) writer.remove(block)
    this.putAt(writer, content, start)
  }

  putAt(writer, content, start) {
    const count = content.maxOffset
    writer.insert(content, start)
    const end = this.editor.model.schema.getNearestSelectionRange(start.getShiftedBy(count), "backward")
    if (end) writer.setSelection(end)
  }

  read(html) {
    return this.editor.data.toModel(this.toView(this.mark(html)), "$root")
  }

  // Words, with or without tags, read as part of the paragraph they go in, or
  // nothing if they don't fit in one.
  line(text) {
    const content = this.read(`<p>${text}</p>`), first = content.getChild(0)
    return content.childCount === 1 && first.is("element", "paragraph") && first
  }

  // Opens a tag or box to be changed: in its form, if one made it, or as code.
  change(element) {
    if (!this.forms?.open(element)) this.open(element)
  }

  codeOf(element) {
    return element.getAttribute(element.is("element", "radiusTag") ? "tag" : "html")
  }

  // A tag's or box's code, or other code for it, in the container it has to
  // itself.
  whole(element, code = this.codeOf(element)) {
    const { model } = this.editor
    const own = surroundings(model, element).findLast((level) => level.own)
    return own ? codeRound(this.editor, own.range, model.createRangeOn(element), code).html : code
  }

  // Asks for a tag's or box's code, with the container it has to itself, and
  // puts it back in the same place. A button brings in what's round that. code
  // is given when a form has changed it.
  open(element, code) {
    const { editor, words } = this, { model } = editor
    const isTag = element.is("element", "radiusTag"), one = model.createRangeOn(element)
    const levels = surroundings(model, element).map(({ range, own }) => ({ own, range: ModelLiveRange.fromRange(range) }))
    let level = levels.findLastIndex(({ own }) => own)
    const written = (text) => level < 0 ? text : codeRound(editor, levels[level].range, one, text).html
    const single = (text) => /^(<\/?r:[^<>]*>|<!--[^]*<\/?r:[^>]*>[^]*-->)$/.test(text)
    const wider = (text) => {
      const inner = level < 0 ? one : levels[level].range
      level++
      const { html, at } = codeRound(editor, levels[level].range, inner, text)
      return { value: html, from: at, to: at + text.length, more: level + 1 < levels.length }
    }
    this.ask({
      title: isTag && level < 0 && !code ? words.tag : words.code, value: written(code ?? this.codeOf(element)),
      rows: isTag && level < 0 && !code ? 3 : 14, save: words.save, wider: level + 1 < levels.length && wider,
      done: (text) => {
        // Gone, if it was deleted or undone while this was open.
        if (!element.root.rootName || element.root.rootName === "$graveyard" || text === written(this.codeOf(element)).trim()) return
        model.change((writer) => {
          if (level >= 0) {
            const range = levels[level].range.toRange(), content = text && this.read(text)
            writer.remove(range)
            return content && this.putAt(writer, content, range.start)
          }
          if (!text) return this.removeWhole(element)
          if (isTag && single(text)) return writer.setAttribute("tag", text, element)
          writer.setSelection(element, "on")
          this.put(text)
        })
      },
      // Half of a pair stays one tag.
      problem: (text) => isTag && level < 0 && !code && !(this.partner(element) ? single(text) : /<\/?r:[^<>]*>/.test(text)) && words.notATag,
      closed: () => levels.forEach(({ range }) => range.detach())
    })
  }

  // A box to write code in. problem says what's wrong with it, if anything.
  // wider gives the code with what's round it, as the button for that asks.
  ask({ title, label = title, value, rows, save, done, problem, closed, wider }) {
    const field = document.createElement("textarea")
    Object.assign(field, { value, rows, spellcheck: false })
    field.setAttribute("aria-label", label)
    const wrong = document.createElement("p")
    wrong.setAttribute("role", "alert")
    const round = document.createElement("button")
    Object.assign(round, { type: "button", className: "radius-round", textContent: this.words.round, hidden: !wider })
    round.addEventListener("click", () => {
      const { value, from, to, more } = wider(field.value.trim())
      Object.assign(field, { value, rows: 14 })
      wrong.textContent = ""
      round.hidden = !more
      field.focus()
      field.setSelectionRange(from, to)
      this.editor.plugins.get("Dialog").view?.updatePosition()
    })
    const content = new View(this.editor.locale)
    content.setTemplate({ tag: "div", attributes: { class: ["ck", "radius-change"] }, children: [field, round, wrong] })
    content.focus = () => field.focus()
    const finish = () => {
      const text = field.value.trim()
      const said = problem?.(text)
      if (said) return void (wrong.textContent = said)
      done(text)
      return true
    }
    this.box({ title, content, save, finish, closed })
  }

  // A dialog. finish, if there's something to save, says whether it can close, as does each of others, more
  // buttons, given as { label, run }.
  box({ title, content, save, finish, others = [], closed }) {
    const { editor, words } = this
    const dialog = editor.plugins.get("Dialog")
    const end = (run) => () => {
      if (!run()) return
      // Closing the box moves the cursor, so it's put back.
      const { model } = editor
      const cursor = model.document.selection.getFirstRange()
      dialog.hide()
      editor.editing.view.focus()
      model.change((writer) => writer.setSelection(cursor))
    }
    dialog.show({
      id: "radius",
      title,
      isModal: true,
      content,
      onHide: closed,
      actionButtons: [
        ...(finish ? [{ label: save, class: "ck-button-action", withText: true, onExecute: end(finish) }] : []),
        ...others.map(({ label, run, made }) => ({ label, withText: true, onExecute: end(run), ...(made && { onCreate: made }) })),
        { label: words.cancel, withText: true, onExecute: () => dialog.hide() }
      ]
    })
  }
}

// Whether the button can be used, and whether something is selected. A code
// block holds words to be read, so code can't go in one.
class CodeCommand extends Command {
  refresh() {
    const { selection } = this.editor.model.document
    this.isEnabled = selection.rangeCount === 1 && !selection.focus.findAncestor("codeBlock", { includeSelf: true })
    this.value = !selection.isCollapsed
  }
}
