// Pasting: from Word, Google Docs, a web page or a PDF, with the formatting
// a page can use (paste.js says which), and a button for the words alone.
// Radius tags among the words become labels.
import { Plugin, PasteFromOffice, ClipboardPipeline, ButtonView, plainTextToHtml, priorities } from "ckeditor5"
import { labelWrittenTags } from "radiant_ck_editor_filter/radius"
import { RadiusTags, OURS } from "radiant_ck_editor_filter/radius_plugin"
import { joinLines, tidyPasted } from "radiant_ck_editor_filter/paste"

// A clipboard with a T.
const ICON = `<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M7 1.5h6A1.5 1.5 0 0 1 14.5 3H16a1.5 1.5 0 0 1 1.5 1.5v12.5a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 17V4.500A1.500 1.500 0 0 1 4 3h1.500A1.500 1.500 0 0 1 7 1.500ZM5.500 4.500H4V17h12V4.500h-1.500A1.500 1.500 0 0 1 13 6H7a1.500 1.500 0 0 1-1.500-1.500ZM7 3v1.500h6V3H7Zm-.5 5h7v2h-1.250v-.750h-1.500v4.500h1V15h-3.500v-1.250h1v-4.500h-1.500V10H6.500V8Z"/></svg>`

export class SitePaste extends Plugin {
  static get requires() { return [PasteFromOffice, ClipboardPipeline, RadiusTags] }

  init() {
    this.words = this.editor.config.get("sitePaste.words") || {}
    this.set("wordsOnly", false)
    this.radius = this.editor.plugins.get(RadiusTags)
    this.taking()
    this.button()
  }

  taking() {
    const { editor } = this, { document } = editor.editing.view
    // Ctrl or Cmd, Shift and V pastes words alone. Not every browser leaves
    // the formatting out itself.
    let shift = false
    this.listenTo(document, "keydown", (_event, { shiftKey }) => { shift = shiftKey })

    this.listenTo(document, "clipboardInput", (_event, data) => {
      const { dataTransfer, method } = data
      const words = dataTransfer.getData("text/plain")
      this.dressed = null
      if (!words || dataTransfer.getData(OURS)) return
      const plain = method === "paste" && (this.wordsOnly || shift)
      if (method === "paste") this.wordsOnly = false
      if (!plain && dataTransfer.getData("text/html")) this.dressed = dataTransfer
      else data.content = this.radius.toView(this.fromWords(words))
    }, { priority: "high" })

    // A code block has taken the words for itself.
    this.listenTo(document, "clipboardInput", (_event, data) => {
      if (typeof data.content !== "string") this.dressed = null
    }, { priority: priorities.low + 20 })

    // After PasteFromOffice has taken what's Word's or Google's, and before
    // the rest is read as if it were a page's own text.
    this.listenTo(document, "clipboardInput", (_event, data) => {
      if (data.dataTransfer === this.dressed && typeof data.content === "string") data.content = this.radius.toView(data.content)
    }, { priority: priorities.low + 5 })

    this.listenTo(editor.plugins.get(ClipboardPipeline), "inputTransformation", (_event, data) => {
      if (data.dataTransfer !== this.dressed) return
      this.dressed = null
      data.content = this.radius.toView(labelWrittenTags(tidyPasted(this.radius.toData(data.content))))
    })
  }

  fromWords(words) {
    return labelWrittenTags(plainTextToHtml(joinLines(words)))
  }

  // Pastes at once if the browser lets it. If not, the next paste is of the
  // words alone.
  button() {
    const { editor, words } = this
    editor.ui.componentFactory.add("pasteWords", (locale) => {
      const button = new ButtonView(locale)
      button.set({ label: words.button, icon: ICON, tooltip: true, isToggleable: true })
      button.bind("isOn").to(this, "wordsOnly")
      button.on("execute", async () => {
        if (this.wordsOnly) return void (this.wordsOnly = false)
        let text = null
        try { text = await navigator.clipboard.readText() } catch { /* not allowed */ }
        if (editor.state === "destroyed") return
        if (text) this.insert(text)
        else {
          this.wordsOnly = true
          alert(words.next)
        }
        editor.editing.view.focus()
      })
      return button
    })
  }

  insert(text) {
    const { model, data } = this.editor
    const { focus } = model.document.selection
    model.change((writer) => {
      if (focus.parent.is("element", "codeBlock")) {
        const code = writer.createDocumentFragment()
        text.split(/\r\n?|\n/).forEach((line, at) => {
          if (at) writer.appendElement("softBreak", code)
          writer.appendText(line, code)
        })
        return void model.insertContent(code)
      }
      model.insertContent(data.toModel(this.radius.toView(this.fromWords(text)), "$clipboardHolder"))
    })
  }
}
