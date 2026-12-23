// CKEditor 5 in place of a text box while its filter select says CKEditor,
// as radiant.ckeditor.js did with CKEditor 4. Choosing another filter puts
// the text box back, with the editor's text. Where the editor would change
// the text's Radius tags, the text box stays, with a note saying so. The
// editor's set-up is in radiant_ck_editor_filter/editor.js, loaded when an
// editor first starts.
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static values = {
    textarea: String,
    select: String,
    filter: { type: String, default: "CKEditor" },
    contentsCss: String,
    specialCharacters: Array,
    keptAsHtml: String
  }

  connect() {
    this.select = document.getElementById(this.selectValue)
    this.textarea = document.getElementById(this.textareaValue)
    // A page part can have another kind of field, such as one line of text.
    if (!this.select || !(this.textarea instanceof HTMLTextAreaElement)) return

    this.toggle = this.toggle.bind(this)
    this.select.addEventListener("change", this.toggle)
    this.reportChanges = this.reportChanges.bind(this)
    this.form = this.textarea.form
    this.form?.addEventListener("unsaved-changes:check", this.reportChanges)
    this.giveText = this.giveText.bind(this)
    this.form?.addEventListener("formdata", this.giveText)
    this.toggle()
  }

  disconnect() {
    this.select?.removeEventListener("change", this.toggle)
    this.form?.removeEventListener("unsaved-changes:check", this.reportChanges)
    this.form?.removeEventListener("formdata", this.giveText)
    this.stop()
  }

  toggle() {
    return this.select.value === this.filterValue ? this.start() : this.stop()
  }

  async start() {
    if (this.editor || this.starting) return
    this.starting = true
    try {
      this.removeNote()
      const { createEditor } = await import("radiant_ck_editor_filter/editor")
      const { editor, changed } = await createEditor(this.textarea, {
        contentsCss: this.contentsCssValue,
        specialCharacters: this.specialCharactersValue,
        onTagChanged: (tag, source) => this.keepAsHtml(tag, source)
      })
      if (!editor) return this.showNote(changed)
      this.editor = editor
      this.startText = editor.getData()
      if (this.select.value !== this.filterValue) await this.stop()
    } finally {
      this.starting = false
    }
  }

  // Radiant's reminder about unsaved changes asks the form's editors whether
  // they have any. The text, the Source view's included, is compared with
  // the editor's own as it started, since it tidies the text box's HTML.
  reportChanges(event) {
    if (this.editor && this.editor.getData() !== this.startText) event.detail.changed = true
  }

  // CKEditor fills in the text box only when the form is sent. Radiant's
  // Preview reads the form without sending it, so it gets the text here.
  giveText(event) {
    if (this.editor && this.textarea.name) event.formData.set(this.textarea.name, this.editor.getData())
  }

  // value: the text box's text, in place of the editor's.
  async stop(value) {
    this.removeNote()
    if (!this.editor) return
    const editor = this.editor
    this.editor = null
    editor.updateSourceElement()
    await editor.destroy()
    if (value !== undefined) this.textarea.value = value
  }

  // Text written in the Source view whose Radius tags the editor would
  // change: the editor stops, and the text box has that text.
  async keepAsHtml(tag, source) {
    await this.stop(source)
    this.showNote(tag)
  }

  showNote(tag) {
    this.removeNote()
    this.note = document.createElement("p")
    this.note.className = "ck_editor_note"
    this.note.textContent = this.keptAsHtmlValue.replace("%{tag}", tag)
    this.textarea.before(this.note)
  }

  removeNote() {
    this.note?.remove()
    this.note = null
  }
}
