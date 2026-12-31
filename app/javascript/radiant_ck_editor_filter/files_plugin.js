// Pictures and files from the site's own store of them, such as the assets
// extension. The store is an element with data-editor-files, and the editor
// asks it by event:
//
// - "editor-files:choose", when the toolbar's button is pressed
// - "editor-files:add", with detail.files, when files are dropped or pasted
//
// The store takes one by preventing its default. Both have detail.place,
// where they go in the text: insert(html), once for each; then end(), or
// end(message) if there's something to say about them, or fail(message) to
// say there what went wrong. Without such an element there's no button, and
// dropped files are left alone.
//
// The text can be edited while files are on their way, as the place moves
// with it, and Save waits for them.
import { Plugin, ButtonView, IconBrowseFiles } from "ckeditor5"

const MARKER = "radiantFiles"
const OURS = "application/x-radiant-ckeditor"

export const filesStore = () => document.querySelector("[data-editor-files]")

export class SiteFiles extends Plugin {
  init() {
    const { editor } = this
    this.words = editor.config.get("siteFiles.words") || {}
    this.places = new Map()
    this.nextPlace = 1
    this.button()
    this.notes()
    this.taking()
    this.saving()
  }

  destroy() {
    for (const [target, name, listener] of this.listeners) target.removeEventListener(name, listener, true)
    super.destroy()
  }

  ask(name, detail) {
    const event = new CustomEvent(`editor-files:${name}`, { detail, cancelable: true })
    if (filesStore()?.dispatchEvent(event) !== false) detail.place.end()
  }

  button() {
    const { editor } = this
    editor.ui.componentFactory.add("siteFiles", (locale) => {
      const button = new ButtonView(locale)
      button.set({ label: this.words.choose, icon: IconBrowseFiles, tooltip: true })
      button.bind("isEnabled").to(editor, "isReadOnly", editor.plugins.get("SourceEditing"), "isSourceEditingMode",
        (readOnly, source) => !readOnly && !source)
      button.on("execute", () => {
        const { selection } = editor.model.document
        this.ask("choose", { place: this.place(selection.getLastRange(), "") })
      })
      return button
    })
  }

  // A place in the text for files that are on their way, with words shown
  // there that aren't part of the text.
  place(range, words) {
    const { editor } = this, { model } = editor
    const name = `${MARKER}:${this.nextPlace++}`
    const state = { words, settled: false, failed: false }
    this.places.set(name, state)
    const at = (position) => model.change((writer) => {
      if (model.markers.has(name)) writer.removeMarker(name)
      writer.addMarker(name, { range: writer.createRange(position), usingOperation: false, affectsData: false })
    })
    at(range.end)

    const remove = () => {
      this.places.delete(name)
      if (model.markers.has(name)) model.change((writer) => writer.removeMarker(name))
      this.saved()
    }
    // Shows a message at the place until it's closed.
    const say = (message, failed) => {
      Object.assign(state, { words: message, settled: true, failed, remove })
      const position = model.markers.get(name)?.getStart()
      if (position) at(position)
      else remove()
    }
    return {
      insert: (html) => {
        // Gone, if the text round it was deleted or the editor was closed.
        if (editor.state === "destroyed") return
        const position = model.markers.get(name)?.getStart() || model.document.selection.getLastPosition()
        model.change((writer) => {
          const content = editor.data.toModel(editor.data.processor.toView(html))
          const { end } = model.insertContent(content, position)
          at(end)
          goOnAfter(model, writer, end)
        })
      },
      end: (message) => {
        if (message && editor.state !== "destroyed") {
          say(message, false)
          this.saved()
        } else {
          remove()
        }
        if (editor.state !== "destroyed") editor.editing.view.focus()
      },
      fail: (message) => {
        if (editor.state === "destroyed") return
        say(message, true)
        this.waiting = null
      }
    }
  }

  notes() {
    const { places, words } = this
    this.editor.conversion.for("editingDowncast").markerToElement({
      model: MARKER,
      view: ({ markerName }, { writer }) => writer.createUIElement("span", { class: "site-files-place" }, function (document) {
        const dom = this.toDomElement(document)
        const state = places.get(markerName)
        if (!state?.words) return dom
        dom.textContent = state.words
        dom.setAttribute("role", "status")
        if (!state.settled) return dom
        dom.classList.toggle("site-files-failed", state.failed)
        const close = document.createElement("button")
        Object.assign(close, { type: "button", textContent: words.close })
        close.addEventListener("click", state.remove)
        dom.append(" ", close)
        return dom
      })
    })
  }

  // Files dropped or pasted. Words copied from Word come with a picture of
  // them, so files that have both words and HTML with them aren't taken.
  taking() {
    const { editor } = this
    // Browsers say a picture dragged within the page is a file.
    let within = false
    this.listeners = [
      [window, "dragstart", () => { within = true }],
      [window, "dragend", () => { within = false }]
    ]
    for (const [target, name, listener] of this.listeners) target.addEventListener(name, listener, true)

    this.listenTo(editor.editing.view.document, "clipboardInput", (event, { dataTransfer, targetRanges, method }) => {
      const files = [...dataTransfer.files]
      if (!files.length || dataTransfer.getData(OURS)) return
      const words = dataTransfer.getData("text/plain")
      if (method === "paste" ? words && dataTransfer.getData("text/html") : within) {
        if (method !== "paste") event.stop()
        return
      }
      event.stop()
      if (!filesStore() || editor.isReadOnly) return
      const range = targetRanges?.[0]
        ? editor.editing.mapper.toModelRange(targetRanges[0])
        : editor.model.document.selection.getLastRange()
      this.ask("add", { files, place: this.place(range, this.words.adding) })
    }, { priority: "highest" })
  }

  // Save, pressed while files are on their way, goes ahead when they're in.
  // If one can't be added, it doesn't, so that can be seen.
  saving() {
    const form = this.editor.sourceElement?.form
    if (!form) return
    const wait = (event) => {
      if (event.target !== form || !this.onTheirWay) return
      event.preventDefault()
      event.stopImmediatePropagation()
      this.waiting = { form, submitter: event.submitter }
    }
    window.addEventListener("submit", wait, true)
    this.listeners.push([window, "submit", wait])
  }

  get onTheirWay() {
    return [...this.places.values()].some(({ words, settled }) => words && !settled)
  }

  saved() {
    const { waiting } = this
    if (!waiting || this.onTheirWay) return
    this.waiting = null
    waiting.form.requestSubmit(waiting.submitter)
  }
}

// A picture that's just gone in would stay selected, and the next thing
// typed would replace it. This goes on after it.
function goOnAfter(model, writer, end) {
  const before = end.nodeBefore
  if (!before || !model.schema.isBlock(before)) {
    writer.setSelection(end)
    return writer.removeSelectionAttribute("linkHref")
  }
  let next = before.nextSibling
  if (!next || model.schema.isObject(next)) {
    next = writer.createElement("paragraph")
    writer.insert(next, before, "after")
  }
  writer.setSelection(next, 0)
}
