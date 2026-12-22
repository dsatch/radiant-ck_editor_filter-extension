// CKEditor 5 with a few buttons, for text members write on the public site
// (radiant_ck_editor_filter/_member_editor). It's loaded by that partial
// alone, by address, so a site's layout needs no importmap. If anything
// fails, the text box stays.
//
// What it can make is what RadiantCkEditorFilter::MemberText keeps.
export async function startMemberEditor(control) {
  const { textarea: id, ckeditor, html, flag, note } = control.dataset
  const textarea = document.getElementById(id)
  if (!textarea || control.dataset.started) return
  control.dataset.started = "true"

  const text = textarea.value
  try {
    const {
      ClassicEditor, Essentials, Paragraph, Bold, Italic, Underline, List, Link, AutoLink, PasteFromOffice
    } = await import(ckeditor)
    // Typed in the text box while the editor was loading: left alone.
    if (textarea.value !== text) return
    if (html !== undefined) textarea.value = html

    const editor = await ClassicEditor.create(textarea, {
      licenseKey: "GPL",
      plugins: [Essentials, Paragraph, Bold, Italic, Underline, List, Link, AutoLink, PasteFromOffice],
      toolbar: ["bold", "italic", "underline", "|", "bulletedList", "numberedList", "|", "link", "|", "undo", "redo"],
      link: { defaultProtocol: "https://", allowedProtocols: ["https", "http", "mailto"] }
    })
    // Tells the server the text is the editor's, not typed in the box.
    const field = document.createElement("input")
    Object.assign(field, { type: "hidden", name: flag, value: "1" })
    textarea.after(field)
    if (note) document.getElementById(note)?.remove()
    return editor
  } catch (error) {
    textarea.value = text
    console.warn("CKEditor couldn't start, so the text box is used", error)
  }
}

document.querySelectorAll("[data-member-editor]").forEach(startMemberEditor)
