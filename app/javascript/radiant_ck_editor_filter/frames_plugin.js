// A frame round the part of a page only some people see: members, or those in
// certain groups (r:if_member, r:unless_member). Its name says who, and opens
// the form to change it (forms_plugin.js). Right after one for some people, a
// frame for everybody else shows as its other half. In the page they're
// ordinary tags, which radius.js finds and puts back.
import { Plugin, Widget, toWidget, toWidgetEditable } from "ckeditor5"
import { frameOf, frameTag } from "radiant_ck_editor_filter/radius"
import { RadiusTags } from "radiant_ck_editor_filter/radius_plugin"

const isFrame = (element) => Boolean(element?.is("element", "radiusFrame"))

export class SiteFrames extends Plugin {
  static get requires() { return [Widget, RadiusTags] }

  init() {
    const { editor } = this
    const { schema, document } = editor.model
    this.captions = new WeakMap()
    schema.register("radiusFrame", { inheritAllFrom: "$blockObject", allowAttributes: ["tag"] })
    schema.register("radiusWithin", { isLimit: true, allowIn: "radiusFrame", allowContentOf: "$root" })
    this.convert()
    this.listenTo(document, "change:data", () => this.name())
    this.listenTo(editor.editing.view.document, "enter", (event, data) => {
      const element = document.selection.getSelectedElement()
      if (!isFrame(element) || editor.isReadOnly) return
      this.change(element)
      data.preventDefault()
      event.stop()
    }, { context: "$capture", priority: "highest" }) // ahead of CKEditor's new line after a widget
  }

  convert() {
    const { editor } = this
    for (const converter of editor.plugins.get(RadiusTags).domConverters) converter.blockElements.push("radius-frame", "radius-within")
    const { conversion } = editor
    conversion.for("upcast").elementToElement({
      view: { name: "radius-frame" },
      model: (element, { writer }) => writer.createElement("radiusFrame", { tag: decodeURIComponent(element.getAttribute("data-tag") || "") }),
      converterPriority: "highest"
    }).elementToElement({ view: { name: "radius-within" }, model: "radiusWithin", converterPriority: "highest" })
    conversion.for("dataDowncast").elementToElement({
      model: { name: "radiusFrame", attributes: ["tag"] },
      view: (element, { writer }) => writer.createContainerElement("radius-frame", { "data-tag": encodeURIComponent(element.getAttribute("tag")) })
    }).elementToElement({ model: "radiusWithin", view: "radius-within" })
    conversion.for("editingDowncast").elementToStructure({
      model: "radiusFrame",
      view: (element, { writer }) => {
        const shown = writer.createContainerElement("div", { class: "radius-frame" })
        const caption = writer.createRawElement("div", { class: "radius-frame-caption" }, (dom) => {
          const button = document.createElement("button")
          button.type = "button"
          button.addEventListener("click", () => this.change(element))
          dom.replaceChildren(button)
          this.captions.set(element, { shown, button })
          this.write(element)
        })
        writer.insert(writer.createPositionAt(shown, 0), caption)
        writer.insert(writer.createPositionAt(shown, 1), writer.createSlot())
        return toWidget(shown, writer, { label: () => this.said(element), hasSelectionHandle: true })
      }
    }).elementToElement({
      model: "radiusWithin",
      view: (_element, { writer }) => toWidgetEditable(writer.createEditableElement("div", { class: "radius-frame-within" }), writer)
    })
  }

  change(element) {
    if (!this.editor.isReadOnly) this.forms?.frame(element)
  }

  all() {
    const { model } = this.editor
    return [...model.createRangeIn(model.document.getRoot()).getItems()].filter(isFrame)
  }

  // A frame and its other half, if it has one, the first of them first. One
  // for people who aren't in it can come first too.
  pair(element) {
    const others = (one, other) => isFrame(one) && isFrame(other) && this.opposite(one, other)
    // Three in a row are a pair and one more, so they're counted from the top.
    let first = element
    while (others(first.previousSibling, first)) first = first.previousSibling
    for (;;) {
      const second = others(first, first.nextSibling) ? first.nextSibling : null
      if (first === element || second === element) return { first, second }
      first = second ? second.nextSibling : first.nextSibling
    }
  }

  opposite(one, other) {
    const [a, b] = [one, other].map((each) => frameOf(each.getAttribute("tag")))
    return a && b && a.others !== b.others && a.groups === b.groups
  }

  isOtherHalf(element) { return this.pair(element).second === element }

  said(element) {
    const { words } = this.forms || {}
    if (!words) return element.getAttribute("tag")
    return this.isOtherHalf(element) ? words.frame.others : `${words.frame.only} ${this.forms.who(element.getAttribute("tag"))}`
  }

  // The names on the frames, which change with what's beside them. They're
  // ours to write, so no frame is drawn afresh under the cursor.
  name() { this.all().forEach((element) => this.write(element)) }

  write(element) {
    const caption = this.captions.get(element)
    if (!caption || element.root.rootName === "$graveyard") return
    const { button } = caption
    const said = this.said(element)
    if (button.textContent === said) return
    button.textContent = said
    button.title = this.forms?.words?.frame.change || ""
    button.classList.toggle("radius-frame-others", Boolean(this.forms?.words) && this.isOtherHalf(element))
  }

  // Puts a frame round the blocks chosen, or the one the cursor's in, and one
  // for everybody else after it.
  add(tag, { others }) {
    const { model, plugins } = this.editor
    model.change((writer) => {
      const range = plugins.get(RadiusTags).blocks()
      let within
      if (range.isCollapsed) {
        within = writer.createElement("radiusWithin")
        writer.appendElement("paragraph", within)
        const element = writer.createElement("radiusFrame", { tag })
        writer.append(within, element)
        writer.insert(element, range.start)
      } else {
        writer.wrap(range, "radiusWithin")
        within = range.start.nodeAfter
        writer.wrap(writer.createRangeOn(within), writer.createElement("radiusFrame", { tag }))
      }
      const end = model.schema.getNearestSelectionRange(writer.createPositionAt(within, "end"), "backward")
      if (end) writer.setSelection(end)
      if (others) this.addOthers(writer, within.parent)
    })
  }

  addOthers(writer, first) {
    const { others, groups } = frameOf(first.getAttribute("tag"))
    const second = writer.createElement("radiusFrame", { tag: frameTag({ others: !others, groups }) })
    const within = writer.createElement("radiusWithin")
    writer.append(within, second)
    writer.appendElement("paragraph", within)
    writer.insert(second, first, "after")
    writer.setSelection(within.getChild(0), "in")
  }

  // Changes who a frame is for, and whether there's another for everybody else.
  alter(element, tag, { others }) {
    const { first, second } = this.pair(element)
    this.editor.model.change((writer) => {
      writer.setAttribute("tag", tag, first)
      if (second && !others) return writer.remove(second)
      if (second) writer.setAttribute("tag", frameTag({ ...frameOf(tag), others: !frameOf(tag).others }), second)
      else if (others) this.addOthers(writer, first)
    })
  }

  // Takes a frame off, with its other half's, and leaves what was in them.
  takeOff(element) {
    const { first, second } = this.pair(element)
    this.editor.model.change((writer) => {
      for (const one of [second, first].filter(Boolean)) {
        const within = one.getChild(0)
        writer.unwrap(one)
        writer.unwrap(within)
      }
    })
  }
}
