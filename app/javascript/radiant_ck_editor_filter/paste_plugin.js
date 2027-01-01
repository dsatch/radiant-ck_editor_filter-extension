// Pasting: from Word, Google Docs, a web page or a PDF, with the formatting
// a page can use (paste.js says which), or the words alone, and a menu of the two.
// Radius tags among the words become labels.
import { Plugin, PasteFromOffice, ClipboardPipeline, View, ButtonView, ListView, ListItemView, createDropdown, plainTextToHtml, priorities } from "ckeditor5"
import { labelWrittenTags } from "radiant_ck_editor_filter/radius"
import { RadiusTags, OURS } from "radiant_ck_editor_filter/radius_plugin"
import { SiteLinks } from "radiant_ck_editor_filter/links_plugin"
import { joinLines, tidyPasted } from "radiant_ck_editor_filter/paste"

export class SitePaste extends Plugin {
  static get requires() { return [PasteFromOffice, ClipboardPipeline, RadiusTags, SiteLinks] }

  init() {
    this.words = this.editor.config.get("sitePaste.words") || {}
    this.wordsOnly = false // for the next paste
    this.radius = this.editor.plugins.get(RadiusTags)
    this.links = this.editor.plugins.get(SiteLinks)
    this.taking()
    this.menu()
  }

  taking() {
    const { editor } = this, { document } = editor.editing.view
    // Ctrl or Cmd, Shift and V pastes words alone. Not every browser leaves
    // the formatting out itself.
    let shift = false
    this.listenTo(document, "keydown", (_event, { shiftKey, ctrlKey, metaKey }) => { shift = shiftKey && (ctrlKey || metaKey) })
    this.listenTo(document, "keyup", () => { shift = false })

    this.listenTo(document, "clipboardInput", (_event, data) => {
      const { dataTransfer, method } = data
      const words = dataTransfer.getData("text/plain")
      this.dressed = null
      if (!words || dataTransfer.getData(OURS)) return
      const plain = method === "paste" && (this.wordsOnly || shift)
      if (method === "paste") this.wordsOnly = shift = false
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
      data.content = this.radius.toView(labelWrittenTags(tidyPasted(this.radius.toData(data.content), this.links.hosts)))
    })
  }

  fromWords(words) {
    return labelWrittenTags(plainTextToHtml(joinLines(words)))
  }

  // The Paste menu: with formatting, or the words alone.
  menu() {
    const { editor, words } = this
    editor.ui.componentFactory.add("sitePaste", (locale) => {
      const dropdown = createDropdown(locale)
      dropdown.buttonView.set({ label: words.button, withText: true, class: "site-paste-button" })
      dropdown.bind("isEnabled").to(editor.commands.get("insertText"), "isEnabled")
      dropdown.once("change:isOpen", () => {
        const list = new ListView(locale)
        list.ariaLabel = words.button
        list.items.addMany([this.row("formatted", "Ctrl+V"), this.row("words", "Ctrl+Shift+V")])
        dropdown.panelView.children.add(list)
        list.delegate("execute").to(dropdown)
        dropdown.on("change:isOpen", (_event, _name, open) => open && list.focus())
        list.focus()
      }, { priority: "highest" })
      return dropdown
    })
  }

  row(way, keystroke) {
    const { locale } = this.editor, words = this.words[way]
    const item = new ListItemView(locale), button = new ButtonView(locale), about = new View(locale)
    button.set({ label: words.name, withText: true, keystroke, withKeystroke: true, class: "site-paste-choice" })
    about.setTemplate({ tag: "span", attributes: { class: ["site-form-about"] }, children: [{ text: words.about }] })
    button.children.add(about)
    button.delegate("execute").to(item)
    button.on("execute", () => this.paste(way))
    item.children.add(button)
    return item
  }

  // Pastes at once if the browser lets it. If not, the person is asked to,
  // and that paste is done the way they chose.
  async paste(way) {
    const { editor } = this, { view } = editor.editing
    this.wordsOnly = false
    const copied = await this.clipboard(way === "words")
    if (editor.state === "destroyed") return
    view.focus()
    this.wordsOnly = way === "words"
    if (!copied) return void alert(this.words[way].next)
    // As if it had been pasted with the keyboard.
    view.getDomRoot().dispatchEvent(new ClipboardEvent("paste", { clipboardData: copied, bubbles: true, cancelable: true }))
  }

  // What's been copied, or null if the browser won't say or there are no words.
  async clipboard(wordsOnly) {
    const copied = new DataTransfer()
    try {
      if (wordsOnly) copied.setData("text/plain", await navigator.clipboard.readText())
      else {
        // Browsers clean the HTML, and with it Word's lists, unless asked not to.
        for (const item of await navigator.clipboard.read({ unsanitized: ["text/html"] })) {
          for (const type of ["text/plain", "text/html"]) {
            if (item.types.includes(type)) copied.setData(type, await (await item.getType(type)).text())
          }
        }
        const ours = this.radius.copied(copied.getData("text/plain"))
        if (ours) copied.setData(OURS, ours)
      }
    } catch { return null }
    return copied.getData("text/plain") || copied.getData("text/html") ? copied : null
  }
}
