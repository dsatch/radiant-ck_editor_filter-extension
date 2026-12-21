// The CKEditor 5 set-up, as radiant.ckeditor.js had it with CKEditor 4
// (NZFFA's and Specialty Timbers' copy, which both sites ran). Loaded by
// the ck-editor controller when an editor starts, so the editor's script
// is only fetched on a page that uses it.
//
// Kept from the old set-up: Radius tags keep their place, shown as markers
// in the text (radius.js; CKEditor 4 hid them), and a text whose tags
// wouldn't come back as they went in stays as HTML; pasting pastes plain
// text (forcePasteAsPlainText); the browser's spell checker is off; images
// align with the image-align-left, -center and -right classes; any HTML is
// kept (allowedContent); comments are kept; tables are written without
// CKEditor 5's figure; extra special characters and the editing stylesheet
// come from the ck_editor.* settings; the toolbar's buttons, in CKEditor
// 5's terms. Not kept: the asset bucket and preview buttons (Radiant 1's
// clipped and page preview extensions), Styles (CKEditor 4's sample
// styles) and the spell-check-as-you-type and paste-from-Word buttons;
// paste code is now a code block.
import {
  ClassicEditor, Plugin, Essentials, Paragraph, Heading, Bold, Italic, Strikethrough, Subscript, Superscript,
  Alignment, List, Indent, BlockQuote, CodeBlock, RemoveFormat, FindAndReplace, Image, ImageBlock, ImageInline,
  ImageInsertViaUrl, ImageStyle, ImageToolbar, ImageCaption, Table, TableToolbar, HorizontalLine,
  SpecialCharacters, SpecialCharactersEssentials, Link, Bookmark, FontColor, FontBackgroundColor, SourceEditing,
  Fullscreen, GeneralHtmlSupport, HtmlComment, PlainTableOutput, plainTextToHtml
} from "ckeditor5"
import { markRadiusTags, restoreRadiusTags, changedRadiusTag } from "radiant_ck_editor_filter/radius"

// Radius tags go into the editor as markers and come out as tags; the
// source view shows them as tags.
class RadiusTags extends Plugin {
  init() {
    const processor = this.editor.data.processor
    const toView = processor.toView.bind(processor)
    const toData = processor.toData.bind(processor)
    processor.toView = (data) => toView(markRadiusTags(data))
    processor.toData = (fragment) => restoreRadiusTags(toData(fragment))
  }
}

// Pasting pastes the text alone.
class PlainTextPaste extends Plugin {
  init() {
    const editor = this.editor
    editor.editing.view.document.on("clipboardInput", (event, data) => {
      const text = data.dataTransfer.getData("text/plain")
      if (text) data.content = editor.data.htmlProcessor.toView(plainTextToHtml(text))
    }, { priority: "high" })
  }
}

const ALIGNED = ["imageBlock", "imageInline"]

export function editorConfig({ specialCharacters = [] } = {}) {
  return {
    licenseKey: "GPL",
    plugins: [
      Essentials, Paragraph, Heading, Bold, Italic, Strikethrough, Subscript, Superscript, Alignment, List, Indent,
      BlockQuote, CodeBlock, RemoveFormat, FindAndReplace, Image, ImageBlock, ImageInline, ImageInsertViaUrl,
      ImageStyle, ImageToolbar, ImageCaption, Table, TableToolbar, HorizontalLine, SpecialCharacters,
      SpecialCharactersEssentials, Link, Bookmark, FontColor, FontBackgroundColor, SourceEditing, Fullscreen,
      GeneralHtmlSupport, HtmlComment, PlainTableOutput, RadiusTags, PlainTextPaste,
      ...(specialCharacters.length ? [siteCharacters(specialCharacters)] : [])
    ],
    toolbar: {
      items: [
        "heading", "|", "undo", "redo", "|", "bold", "italic", "strikethrough", "subscript", "superscript", "|",
        "alignment", "|", "numberedList", "bulletedList", "outdent", "indent", "blockQuote", "|",
        "codeBlock", "removeFormat", "|", "findAndReplace", "|",
        "insertImage", "insertTable", "horizontalLine", "specialCharacters", "|",
        "link", "bookmark", "|", "fontColor", "fontBackgroundColor", "|", "sourceEditing", "fullscreen"
      ],
      shouldNotGroupWhenFull: true
    },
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
    // Any HTML is kept as written, as the old allowedContent = true had it.
    htmlSupport: { allow: [{ name: /.*/, attributes: true, classes: true, styles: true }] }
  }
}

// The site's extra special characters, as their own group.
function siteCharacters(characters) {
  return class SiteCharacters extends Plugin {
    init() {
      this.editor.plugins.get("SpecialCharacters").addItems(
        "Site", characters.map((character) => ({ title: character, character })), { label: "Site" }
      )
    }
  }
}

// The editing stylesheet applies to the editor's text alone: CKEditor 5
// has no frame of its own, so its rules are scoped to the editing area.
const scopedStylesheets = new Set()
export async function addContentsCss(url) {
  if (!url || scopedStylesheets.has(url)) return
  scopedStylesheets.add(url)
  try {
    const response = await fetch(url)
    if (!response.ok) return
    const absolute = new URL(url, document.baseURI)
    const css = (await response.text()).replace(/url\((['"]?)(?!data:|https?:|\/)([^'")]+)\1\)/g,
      (_match, quote, path) => `url(${quote}${new URL(path, absolute)}${quote})`)
    const style = document.createElement("style")
    style.dataset.ckEditorContentsCss = url
    style.textContent = `@scope (.ck-editor__editable_inline) {\n${css}\n}`
    document.head.append(style)
  } catch (error) {
    console.warn("CKEditor: the editing stylesheet couldn't be loaded", url, error)
  }
}

// Starts an editor in place of the text box, unless it would change the
// text's Radius tags: then the text box stays as it was, and the tag is
// given as changed. Text written in the Source view is checked when the
// view closes, and onTagChanged is told the tag and that text.
export async function createEditor(textarea, { contentsCss, specialCharacters, onTagChanged } = {}) {
  addContentsCss(contentsCss)
  const html = textarea.value
  const editor = await ClassicEditor.create(textarea, editorConfig({ specialCharacters }))
  const changed = changedRadiusTag(html, editor.getData())
  if (changed !== null) {
    await editor.destroy()
    textarea.value = html
    return { changed }
  }
  editor.editing.view.change((writer) => writer.setAttribute("spellcheck", "false", editor.editing.view.document.getRoot()))

  let source
  editor.data.on("set", (_event, [data]) => { source = typeof data === "string" ? data : data?.main }, { priority: "high" })
  editor.data.on("set", () => {
    const tag = typeof source === "string" ? changedRadiusTag(source, editor.getData()) : null
    if (tag !== null) setTimeout(() => onTagChanged?.(tag, source))
  }, { priority: "low" })
  return { editor }
}
