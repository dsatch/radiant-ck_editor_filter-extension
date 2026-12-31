// Shows Radius tags in the editor: each as a solid label, and what CKEditor
// would change as a box of code (radius.js says which). Both move, copy and
// delete whole, so neither can be spoilt by the editor's buttons. A double
// click, Enter, or a box's Edit button opens it to be changed. A button puts
// new code in, and opens what's selected as one piece of code.
import {
  Plugin, Command, Dialog, View, ButtonView, IconCode, ModelLiveRange, toWidget, viewToModelPositionOutsideModelElement, viewToPlainText
} from "ckeditor5"
import { markForEditor, restoreRadiusTags, changes, boxed } from "radiant_ck_editor_filter/radius"

export const OURS = "application/x-radiant-ckeditor"
const escaped = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;")
const BLOCK = /<(?:address|article|aside|blockquote|caption|dd|div|dl|dt|fieldset|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul)\b/i
const PAIRED = /^<(\/?)(r:[^\s>\/]+)[^>]*?(\/?)>$/
const ELEMENTS = [
  { model: "radiusTag", attribute: "tag", view: "radius-tag", data: "data-tag" },
  { model: "radiusBox", attribute: "html", view: "radius-box", data: "data-html" }
]

export class RadiusTags extends Plugin {
  static get requires() { return [Dialog] }

  init() {
    this.words = this.editor.config.get("radius.words") || {}
    this.schema()
    this.convert()
    this.text()
    this.clipboard()
    this.editing()
    this.button()
  }

  // The tag or box that's selected, if one is.
  get selected() {
    const element = this.editor.model.document.selection.getSelectedElement()
    return ELEMENTS.some(({ model }) => element?.is("element", model)) ? element : null
  }

  schema() {
    const { schema } = this.editor.model
    schema.register("radiusTag", { inheritAllFrom: "$inlineObject", allowAttributes: ["tag", "alone"], allowAttributesOf: "$text" })
    schema.register("radiusBox", { inheritAllFrom: "$blockObject", allowAttributes: ["html"] })
  }

  convert() {
    const { editor } = this
    for (const converter of [editor.data.htmlProcessor.domConverter, editor.editing.view.domConverter]) {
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
      model: { name: "radiusTag", attributes: ["tag"] },
      view: (element, { writer }) => {
        const tag = element.getAttribute("tag")
        const shown = writer.createContainerElement("span", { class: "radius-tag", title: this.words.change })
        writer.insert(writer.createPositionAt(shown, 0), writer.createText(tag))
        return toWidget(shown, writer, { label: tag })
      }
    })
    editor.conversion.for("editingDowncast").elementToElement({
      model: { name: "radiusBox", attributes: ["html"] },
      view: (element, { writer }) => {
        const html = element.getAttribute("html")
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

  // A text goes in marked, and comes out as it was written. Once in, it's
  // checked again: the editor tidies a whole text more than a part of one.
  text() {
    const { data } = this.editor
    const processor = data.processor
    const toView = this.toView = processor.toView.bind(processor)
    const toData = this.toData = processor.toData.bind(processor)
    const roundTrip = (marked) => toData(data.toView(data.toModel(toView(marked), "$root")))
    this.mark = (html) => markForEditor(html, roundTrip)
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
      dataTransfer.setData("text/plain", viewToPlainText(this.editor.data.htmlProcessor.domConverter, this.toView(words)))
    }, { priority: "lowest" })

    this.listenTo(document, "clipboardInput", (_event, data) => {
      const ours = data.dataTransfer.getData(OURS)
      if (ours) data.content = this.toView(ours)
    }, { priority: "high" })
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
    this.listenTo(document, "enter", open, { priority: "highest" })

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

  // The other tag of an opening or closing one's pair, if it has one.
  partner(tag) {
    const open = []
    for (const one of this.editor.model.createRangeIn(tag.root).getItems()) {
      if (!one.is("element", "radiusTag")) continue
      const [, closing, name, single] = one.getAttribute("tag").match(PAIRED) || []
      if (!name || single) continue
      if (!closing) open.push([name, one])
      else {
        const at = open.findLastIndex(([other]) => other === name)
        if (at < 0) continue
        const [, first] = open[at]
        open.length = at
        if (first === tag || one === tag) return first === tag ? one : first
      }
    }
    return null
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
    const holds = (parent, name) => model.schema.checkChild(parent, name)
    if (range.start.parent === range.end.parent && holds(range.start.parent, "$text")) return { range }
    let common = range.getCommonAncestor()
    while (common.parent && !holds(common, "paragraph")) common = common.parent
    const depth = common.getPath().length
    const from = range.start.path[depth]
    let to = range.end.path[depth]
    // Ending at the very start of a block, such as after a triple click, doesn't include it.
    if (range.end.path.length > depth + 1 && (range.end.path.slice(depth + 1).some((at) => at > 0) || to === from)) to++
    return { blocks: true, range: model.createRange(model.createPositionAt(common, from), model.createPositionAt(common, to)) }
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

  code() {
    const { editor, words } = this
    const { model } = editor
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

  // Puts code in place of what's chosen, or at the cursor.
  put(text) {
    const { model } = this.editor
    const { range, blocks } = this.chosen
    const items = [...range.getItems()]
    const isTag = (item) => item.is("element", "radiusTag")
    const tags = items.filter(isTag)
    // Whether the tags put in stand between blocks, or in a paragraph.
    const alone = !text.replace(/<\/?r:[^>]*>/g, "").trim() &&
      (tags.length ? tags.some((tag) => tag.getAttribute("alone")) : range.start.parent.isEmpty)
    const inside = !blocks && !BLOCK.test(text) && this.line(text)
    model.change((writer) => {
      if (blocks) {
        const content = this.read(text), { start } = range, count = content.maxOffset
        writer.remove(range)
        writer.insert(content, start)
        const end = model.schema.getNearestSelectionRange(start.getShiftedBy(count), "backward")
        return end && writer.setSelection(end)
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
    const count = content.maxOffset
    const start = at.isAtStart ? writer.createPositionBefore(block)
      : at.isAtEnd ? writer.createPositionAfter(block) : writer.split(at).position
    if (block.isEmpty) writer.remove(block)
    writer.insert(content, start)
    const end = model.schema.getNearestSelectionRange(start.getShiftedBy(count), "backward")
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

  // Asks for a tag's or box's code, and puts it back in the same place.
  change(element) {
    const { editor, words } = this
    const isTag = element.is("element", "radiusTag")
    this.ask({
      title: isTag ? words.tag : words.code, value: element.getAttribute(isTag ? "tag" : "html"), rows: isTag ? 3 : 14, save: words.save,
      done: (text) => {
        // Gone, if it was deleted or undone while this was open.
        if (!element.root.rootName) return
        editor.model.change((writer) => {
          if (isTag) return writer.setAttribute("tag", text, element)
          writer.setSelection(element, "on")
          editor.model.insertContent(editor.data.toModel(this.toView(this.mark(text)), "$root"))
        })
      },
      problem: (text) => isTag && !/^(<\/?r:[^<>]*>|<!--[^]*<\/?r:[^>]*>[^]*-->)$/.test(text) && words.notATag
    })
  }

  // A box to write code in. problem says what's wrong with it, if anything.
  ask({ title, label = title, value, rows, save, done, problem, closed }) {
    const { editor, words } = this
    const dialog = editor.plugins.get("Dialog")
    const field = document.createElement("textarea")
    Object.assign(field, { value, rows, spellcheck: false })
    field.setAttribute("aria-label", label)
    const wrong = document.createElement("p")
    wrong.setAttribute("role", "alert")
    const content = new View(editor.locale)
    content.setTemplate({ tag: "div", attributes: { class: ["ck", "radius-change"] }, children: [field, wrong] })
    content.focus = () => field.focus()
    const finish = () => {
      const text = field.value.trim()
      const said = problem?.(text)
      if (said) return (wrong.textContent = said)
      done(text)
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
        { label: save, class: "ck-button-action", withText: true, onExecute: finish },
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
