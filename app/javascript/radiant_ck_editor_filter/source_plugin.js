// Opens the Source view where the cursor was, in place of at the top, and goes
// back to the same place in the editor.
import { Plugin, SourceEditing } from "ckeditor5"
import { RadiusTags } from "radiant_ck_editor_filter/radius_plugin"
import { MARK, codeRound, samePlace, marked } from "radiant_ck_editor_filter/surroundings"

export class SourcePlace extends Plugin {
  static get requires() { return [SourceEditing, RadiusTags] }

  init() {
    const source = this.editor.plugins.get(SourceEditing)
    let place = null
    // Before and after CKEditor changes the view. Not finding the place is no
    // reason not to change it.
    const quietly = (run) => { try { return run() } catch (error) { console.warn("CKEditor: the place in the text wasn't found", error) } }
    this.listenTo(source, "change:isSourceEditingMode", (_event, _name, on) => { place = quietly(() => on ? this.inText() : this.inCode()) }, { priority: "highest" })
    this.listenTo(source, "change:isSourceEditingMode", (_event, _name, on) => {
      if (place != null) quietly(() => on ? this.showCode(place) : this.showText(place))
    }, { priority: "lowest" })
  }

  get field() { return this.editor.ui.getEditableElement("sourceEditing:main") }

  // The code before the cursor, or before what's selected.
  inText() {
    const { model } = this.editor
    const { html, at } = codeRound(this.editor, model.createRangeIn(model.document.getRoot()), model.createRange(model.document.selection.getFirstPosition()), "")
    // A space before the mark was written to last.
    return at < 0 ? null : html.slice(0, at).replace(/&nbsp;$/, " ")
  }

  showCode(before) {
    const { field } = this, at = samePlace(before, field.value)
    field.setSelectionRange(at, at)
    // A copy of the text shows how far down the place is.
    const copy = document.createElement("div"), line = document.createElement("span")
    copy.className = "site-source-place"
    const { font, letterSpacing, padding, borderWidth, tabSize } = getComputedStyle(field)
    Object.assign(copy.style, { font, letterSpacing, padding, borderWidth, tabSize })
    const from = field.value.lastIndexOf("\n", at - 1) + 1
    line.textContent = field.value.slice(from).match(/^[^\n]*/)[0] || " "
    copy.append(field.value.slice(0, from), line)
    field.parentElement.append(copy)
    this.show(line)
    setTimeout(() => copy.remove(), 2000)
    field.addEventListener("input", () => copy.remove(), { once: true })
  }

  // Where the cursor is in the code, as a path in the text it makes.
  inCode() {
    const { field } = this, { model, plugins } = this.editor
    const content = plugins.get(RadiusTags).read(marked(field.value, field.selectionStart))
    for (const one of model.createRangeIn(content).getItems()) {
      const code = one.is("element") && (one.getAttribute("tag") || one.getAttribute("html"))
      if (code && code.includes(MARK)) return one.getPath()
    }
    return null
  }

  showText(path) {
    const { model, editing } = this.editor
    model.change((writer) => {
      let parent = model.document.getRoot(), at = 0
      for (const [depth, offset] of path.entries()) {
        at = Math.min(offset, parent.maxOffset)
        const next = parent.getChild(parent.offsetToIndex(Math.min(at, Math.max(parent.maxOffset - 1, 0))))
        if (depth === path.length - 1 || !next?.is("element") || model.schema.isObject(next) && !next.childCount) break
        parent = next
        at = 0
      }
      const range = model.schema.getNearestSelectionRange(writer.createPositionAt(parent, at), "forward")
      if (range) writer.setSelection(range)
    })
    const { selection } = model.document
    const element = selection.getSelectedElement() || selection.getFirstPosition().parent
    const view = editing.mapper.toViewElement(element)
    const shown = view && editing.view.domConverter.mapViewToDom(view)
    if (shown) this.show(shown)
  }

  // Scrolls to something, unless it can be seen well already.
  show(element) {
    const { top } = element.getBoundingClientRect()
    if (top < window.innerHeight * 0.2 || top > window.innerHeight * 0.8) element.scrollIntoView({ block: "center" })
  }
}
