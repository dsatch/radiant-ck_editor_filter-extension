// CKEditor 5 in place of a text box while its filter select says CKEditor,
// as radiant.ckeditor.js did with CKEditor 4. Choosing another filter puts
// the text box back, with the editor's text. The editor's set-up is in
// radiant_ck_editor_filter/editor.js, loaded when an editor first starts.
import { Controller } from "@hotwired/stimulus"

export default class extends Controller {
  static values = {
    textarea: String,
    select: String,
    filter: { type: String, default: "CKEditor" },
    contentsCss: String,
    specialCharacters: Array,
    radiusWords: Object,
    filesWords: Object,
    pasteWords: Object,
    links: Object,
    tables: Object,
    forms: Object,
    wordCountWords: Object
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
      const { createEditor } = await import("radiant_ck_editor_filter/editor")
      this.editor = await createEditor(this.textarea, {
        contentsCss: this.contentsCssValue,
        specialCharacters: this.specialCharactersValue,
        radiusWords: this.radiusWordsValue,
        filesWords: this.filesWordsValue,
        pasteWords: this.pasteWordsValue,
        links: this.linksValue,
        tables: this.tablesValue,
        forms: this.formsValue,
        wordCountWords: this.wordCountWordsValue
      })
      this.startText = this.editor.getData()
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

  async stop() {
    if (!this.editor) return
    const editor = this.editor
    this.editor = null
    editor.updateSourceElement()
    await editor.destroy()
  }
}
