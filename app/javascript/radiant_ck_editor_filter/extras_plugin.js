// Small things that help with writing: a div in place of a paragraph, lists that
// start as they're typed, and a count of the words.
import { Plugin, HeadingEditing, List, Delete, WordCount, blockAutoformatEditing } from "ckeditor5"

// Div, after the headings. The HTML support already keeps divs, and this is its
// name for one with only words in it. It isn't one of the editor's heading
// options, as they'd read every div as this kind, and lose those round
// paragraphs, lists and the like. It has to come before Heading in the editor's
// plugins, as that makes the box's list as it starts. With a card or box of code
// selected, it puts a div round that, or takes off one it has to itself, which
// Paragraph does too.
const DIV = "htmlDivParagraph"

export class SiteDivs extends Plugin {
  static get requires() { return [HeadingEditing] }

  init() {
    const { config, commands } = this.editor
    commands.get("heading").modelElements.push(DIV)
    config.set("heading.options", [...config.get("heading.options"), { model: DIV, title: "Div", class: "ck-heading_paragraph" }])
    for (const name of ["heading", "paragraph"]) this.cards(commands.get(name), name)
    this.editor.ui.once("ready", () => this.choices())
  }

  // The box of code or card that's selected, unless it's a list's item.
  get card() {
    const element = this.editor.model.document.selection.getSelectedElement()
    return element?.is("element", "radiusBox") && !element.hasAttribute("listItemId") ? element : null
  }

  // The div a card has to itself.
  holder({ parent }) {
    return parent.is("element", "htmlDiv") && parent.childCount === 1 && !parent.hasAttribute("listItemId") ? parent : null
  }

  cards(command, name) {
    const { model } = this.editor
    const refresh = command.refresh.bind(command)
    command.refresh = () => {
      refresh()
      const { card } = this
      if (!card) return
      const held = Boolean(this.holder(card))
      command.isEnabled = held || (name === "heading" && model.schema.checkChild(card.parent, "htmlDiv"))
      command.value = name === "heading" && held && DIV
    }
    command.on("execute", (event, [{ value } = {}]) => {
      const { card } = this
      if (!card) return
      event.stop()
      if (name === "heading" && value !== DIV) return
      const held = this.holder(card)
      model.change((writer) => {
        if (held) writer.unwrap(held)
        else if (name === "heading") writer.wrap(writer.createRangeOn(card), "htmlDiv")
        writer.setSelection(card, "on")
      })
    }, { priority: "high" })
  }

  // The headings can't be chosen for a card.
  choices() {
    const box = [...this.editor.ui.view.toolbar.items].find(({ element }) => element?.classList.contains("ck-heading-dropdown"))
    box?.on("change:isOpen", () => {
      for (const item of box.listView?.items || []) {
        const button = item.children?.first
        if (/^Heading/.test(button?.label)) button.isEnabled = !this.card
      }
    })
  }
}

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
