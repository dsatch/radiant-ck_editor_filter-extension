// The CKEditor 5 set-up, as radiant.ckeditor.js had it with CKEditor 4
// (NZFFA's and Specialty Timbers' copy, which both sites ran). Loaded by
// the ck-editor controller when an editor starts, so the editor's script
// is only fetched on a page that uses it.
//
// Kept from the old set-up: Radius tags keep their place, shown as labels
// and boxes of code (radius_plugin.js; CKEditor 4 hid them); images align with the
// image-align-left, -center and -right classes; any HTML is kept
// (allowedContent); comments are kept; tables are written without CKEditor
// 5's figure or classes; extra special characters and the editing stylesheet come from
// the ck_editor.* settings; the toolbar's buttons, in CKEditor 5's terms.
// The assets extension's files have a button and can be dropped in
// (files_plugin.js), in place of the old asset bucket. The link button can
// search for a page (links_plugin.js). Pasting keeps the formatting a page
// can use, and has a button for the words alone, which was all CKEditor 4's
// set-up pasted (paste_plugin.js). Tables' columns can be dragged to a width,
// and a table can have a caption and one of the site's classes
// (tables_plugin.js). Headings are 1 to 4, and there's Div beside them, which also goes
// round a card. The Source view opens where the cursor was
// (source_plugin.js). Lists start as they're typed, and the words are counted
// (extras_plugin.js).
//
// Not kept: the preview button (Radiant 1's page preview extension), Styles
// (CKEditor 4's sample styles) and the spell-check-as-you-type and
// paste-from-Word buttons (the browser checks the spelling, and pasting
// knows Word); the code button puts Radius tags and HTML in, as Paste code
// did (radius_plugin.js).
import {
  ClassicEditor, Plugin, Essentials, Paragraph, Heading, Bold, Italic, Strikethrough, Subscript, Superscript,
  Alignment, List, Indent, BlockQuote, CodeBlock, RemoveFormat, FindAndReplace, Image, ImageBlock, ImageInline,
  ImageInsertViaUrl, ImageStyle, ImageToolbar, ImageCaption, Table, TableToolbar, HorizontalLine,
  SpecialCharacters, SpecialCharactersEssentials, Link, LinkImage, Bookmark, FontColor, FontBackgroundColor, SourceEditing,
  Fullscreen, GeneralHtmlSupport, HtmlComment, PlainTableOutput
} from "ckeditor5"
import { RadiusTags } from "radiant_ck_editor_filter/radius_plugin"
import { SiteForms } from "radiant_ck_editor_filter/forms_plugin"
import { SiteLinks } from "radiant_ck_editor_filter/links_plugin"
import { SiteTables } from "radiant_ck_editor_filter/tables_plugin"
import { SourcePlace } from "radiant_ck_editor_filter/source_plugin"
import { SitePaste } from "radiant_ck_editor_filter/paste_plugin"
import { SiteDivs, SiteLists, SiteWordCount } from "radiant_ck_editor_filter/extras_plugin"
import { SiteFiles, filesStore } from "radiant_ck_editor_filter/files_plugin"

// Each heading's name is its tag's: CKEditor's own "Heading 1" is an h2.
// extras_plugin.js adds Div.
const HEADINGS = [
  { model: "paragraph", title: "Paragraph", class: "ck-heading_paragraph" },
  ...[1, 2, 3, 4].map((n) => ({ model: `heading${n}`, view: `h${n}`, title: `Heading ${n}`, class: `ck-heading_heading${n}` }))
]

const ALIGNED = ["imageBlock", "imageInline"]

export function editorConfig({ contentsCss = "", specialCharacters = [], radiusWords = {}, filesWords = {}, pasteWords = {}, links = {}, tables = {}, wordCountWords = {}, forms = {} } = {}) {
  return {
    contentsCss,
    radius: { words: radiusWords },
    siteFiles: { words: filesWords },
    siteLinks: links,
    siteTables: tables,
    siteForms: forms,
    siteWordCount: { words: wordCountWords },
    sitePaste: { words: pasteWords },
    licenseKey: "GPL",
    plugins: [
      Essentials, Paragraph, SiteDivs, Heading, Bold, Italic, Strikethrough, Subscript, Superscript, Alignment, List, Indent,
      BlockQuote, CodeBlock, RemoveFormat, FindAndReplace, Image, ImageBlock, ImageInline, ImageInsertViaUrl,
      ImageStyle, ImageToolbar, ImageCaption, Table, TableToolbar, HorizontalLine, SpecialCharacters,
      SpecialCharactersEssentials, Link, LinkImage, Bookmark, FontColor, FontBackgroundColor, SourceEditing, Fullscreen,
      GeneralHtmlSupport, HtmlComment, PlainTableOutput, RadiusTags, SiteFiles, SiteLinks, SitePaste, SiteTables,
      SiteLists, SiteWordCount, SiteForms, SourcePlace,
      ...(specialCharacters.length ? [siteCharacters(specialCharacters)] : [])
    ],
    toolbar: {
      items: [
        "heading", "|", "undo", "redo", "|", "bold", "italic", "strikethrough", "subscript", "superscript", "|",
        "alignment", "|", "numberedList", "bulletedList", "outdent", "indent", "blockQuote", "|",
        ...(forms.words ? ["siteForms"] : []), ...(forms.limited ? [] : ["siteCode"]), "sitePaste", "removeFormat", "|", "findAndReplace", "|",
        ...(filesStore() ? ["siteFiles"] : []), "insertImage", "insertTable", "horizontalLine", "specialCharacters", "|",
        "link", "bookmark", "|", "fontColor", "fontBackgroundColor", "|", "sourceEditing", "fullscreen"
      ],
      shouldNotGroupWhenFull: true
    },
    heading: { options: HEADINGS },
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
                "toggleImageCaption", "imageTextAlternative", "linkImage"]
    },
    table: { contentToolbar: ["tableColumn", "tableRow", "mergeTableCells", "|", "siteTableStyle", "toggleTableCaption"] },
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

// Starts an editor in place of the text box.
export async function createEditor(textarea, { contentsCss, ...options } = {}) {
  addContentsCss(contentsCss)
  return ClassicEditor.create(textarea, editorConfig({ contentsCss, ...options }))
}
