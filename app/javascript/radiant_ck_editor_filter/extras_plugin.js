// Small things that help with writing: lists that start as they're typed, and
// a count of the words.
import { Plugin, List, Delete, WordCount, blockAutoformatEditing } from "ckeditor5"

// "* " or "- " at the start of a line begins a bulleted list, and "1. " a
// numbered one. CKEditor's Autoformat isn't used: it makes a list from any
// number, so a line starting "2026. " would become "1.", and has other
// shortcuts, such as asterisks for bold, that change what somebody meant.
export class SiteLists extends Plugin {
  static get requires() { return [List, Delete] }

  afterInit() {
    blockAutoformatEditing(this.editor, this, /^[*-]\s$/, "bulletedList")
    blockAutoformatEditing(this.editor, this, /^1[.)]\s$/, "numberedList")
  }
}

// The number of words, below the editor. A Radius tag isn't a word, nor is
// anything it puts in the page. The count goes away in the Source view,
// where it isn't kept up to date.
export class SiteWordCount extends Plugin {
  static get requires() { return [WordCount] }

  init() {
    const { editor } = this
    const { one = "", other = "" } = editor.config.get("siteWordCount.words") || {}
    const place = document.createElement("p")
    place.className = "site-word-count"
    const show = (words) => {
      place.textContent = words === 1 ? one : other.replace("%{count}", words.toLocaleString(document.documentElement.lang || undefined))
    }
    const count = editor.plugins.get(WordCount)
    count.on("change:words", (_event, _name, words) => show(words))
    editor.once("ready", () => {
      show(count.words)
      editor.ui.view.element.append(place)
    })
    editor.plugins.get("SourceEditing").on("change:isSourceEditingMode", (_event, _name, source) => { place.hidden = source })
  }
}
