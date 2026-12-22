// CKEditor 5 with a few buttons, for text members write on the public site
// (radiant_ck_editor_filter/_member_editor). It's loaded by that partial
// alone, by address, so a site's layout needs no importmap. If anything
// fails, the text box stays.
//
// What it can make is what RadiantCkEditorFilter::MemberText keeps. With
// data-rich it also does headings, quotes, alignment, images and tables,
// for a page that cleans its text itself (the forum extension's).
//
// A page can put HTML where the cursor is, such as an attached image, by
// sending the text box a "member-editor:insert" event with it as
// detail.html. The event's default is prevented when the editor takes it.

// Not made by the buttons, but kept in a text that has them.
const OLDER = /^(abbr|b|bdo|big|cite|code|col|colgroup|del|dfn|dl|dt|dd|em|font|hgroup|hr|i|img|ins|kbd|mark|p|pre|q|s|samp|small|span|strike|strong|sub|sup|table|tbody|td|tfoot|th|thead|time|tr|u|var|wbr)$/
const ALIGNED = ["imageBlock", "imageInline"]

function richConfig(ck) {
  return {
    plugins: [
      ck.Heading, ck.Strikethrough, ck.BlockQuote, ck.Alignment, ck.Indent, ck.Image, ck.ImageBlock, ck.ImageInline,
      ck.ImageStyle, ck.ImageToolbar, ck.ImageCaption, ck.ImageTextAlternative, ck.ImageResize, ck.Table, ck.TableToolbar,
      ck.PlainTableOutput, ck.GeneralHtmlSupport
    ],
    toolbar: ["heading", "|", "bold", "italic", "underline", "strikethrough", "|", "bulletedList", "numberedList", "blockQuote", "|",
              "alignment", "|", "link", "insertTable", "|", "undo", "redo"],
    image: {
      styles: {
        options: [
          { name: "alignLeft", modelElements: ALIGNED, className: "image-align-left" },
          { name: "alignCenter", modelElements: ["imageBlock"], className: "image-align-center" },
          { name: "alignRight", modelElements: ALIGNED, className: "image-align-right" },
          "inline", "block"
        ]
      },
      toolbar: ["imageStyle:alignLeft", "imageStyle:alignCenter", "imageStyle:alignRight", "|",
                "toggleImageCaption", "imageTextAlternative"]
    },
    table: { contentToolbar: ["tableColumn", "tableRow", "mergeTableCells"] },
    htmlSupport: { allow: [{ name: OLDER, attributes: true, classes: true }] }
  }
}

function insertHtml(editor, html) {
  const content = editor.data.toModel(editor.data.processor.toView(html))
  editor.model.insertContent(content)
  editor.editing.view.focus()
}

export async function startMemberEditor(control) {
  const { textarea: id, ckeditor, html, flag, note, rich } = control.dataset
  const textarea = document.getElementById(id)
  if (!textarea || control.dataset.started) return
  control.dataset.started = "true"

  const text = textarea.value
  try {
    const ck = await import(ckeditor)
    const { ClassicEditor, Essentials, Paragraph, Bold, Italic, Underline, List, Link, AutoLink, PasteFromOffice } = ck
    // Typed in the text box while the editor was loading: left alone.
    if (textarea.value !== text) return
    if (html !== undefined) textarea.value = html

    const { plugins = [], ...more } = rich === undefined ? {} : richConfig(ck)
    const editor = await ClassicEditor.create(textarea, {
      licenseKey: "GPL",
      plugins: [Essentials, Paragraph, Bold, Italic, Underline, List, Link, AutoLink, PasteFromOffice, ...plugins],
      toolbar: ["bold", "italic", "underline", "|", "bulletedList", "numberedList", "|", "link", "|", "undo", "redo"],
      link: { defaultProtocol: "https://", allowedProtocols: ["https", "http", "mailto"] },
      ...more
    })
    textarea.addEventListener("member-editor:insert", (event) => {
      event.preventDefault()
      insertHtml(editor, event.detail.html)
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
