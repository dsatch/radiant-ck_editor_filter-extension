// Shows Radius tags in the editor: each as a solid label, and what CKEditor
// would change as a box of code (radius.js says which). Both move, copy and
// delete whole, so neither can be spoilt by the editor's buttons. A double
// click, Enter, or a box's Edit button opens it to be changed.
import {
  Plugin, Dialog, View, toWidget, viewToModelPositionOutsideModelElement, viewToPlainText, plainTextToHtml
} from "ckeditor5"
import { markForEditor, restoreRadiusTags, changes, labelWrittenTags, boxed } from "radiant_ck_editor_filter/radius"

const OURS = "application/x-radiant-ckeditor"
const escaped = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;")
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

  // Pasting pastes the words alone, with any Radius tags in them as labels.
  // What's copied or dragged from an editor of ours comes as it was there.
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
      const words = data.dataTransfer.getData("text/plain")
      if (ours) data.content = this.toView(ours)
      else if (words) data.content = this.toView(labelWrittenTags(plainTextToHtml(words)))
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

  // Asks for a tag's or box's code, and puts it back in the same place.
  change(element) {
    const { editor, words } = this
    const dialog = editor.plugins.get("Dialog")
    const isTag = element.is("element", "radiusTag")
    const field = document.createElement("textarea")
    Object.assign(field, { value: element.getAttribute(isTag ? "tag" : "html"), rows: isTag ? 3 : 14, spellcheck: false })
    field.setAttribute("aria-label", isTag ? words.tag : words.code)
    const problem = document.createElement("p")
    problem.setAttribute("role", "alert")
    const content = new View(editor.locale)
    content.setTemplate({ tag: "div", attributes: { class: ["ck", "radius-change"] }, children: [field, problem] })
    content.focus = () => field.focus()

    const save = () => {
      const text = field.value.trim()
      if (isTag && !/^(<\/?r:[^<>]*>|<!--[^]*<\/?r:[^>]*>[^]*-->)$/.test(text)) return (problem.textContent = words.notATag)
      dialog.hide()
      // Gone, if it was deleted or undone while this was open.
      if (element.root.rootName) {
        editor.model.change((writer) => {
          if (isTag) return writer.setAttribute("tag", text, element)
          writer.setSelection(element, "on")
          editor.model.insertContent(editor.data.toModel(this.toView(this.mark(text)), "$root"))
        })
      }
      editor.editing.view.focus()
    }
    dialog.show({
      id: "radius",
      title: isTag ? words.tag : words.code,
      isModal: true,
      content,
      actionButtons: [
        { label: words.save, class: "ck-button-action", withText: true, onExecute: save },
        { label: words.cancel, withText: true, onExecute: () => dialog.hide() }
      ]
    })
  }
}
