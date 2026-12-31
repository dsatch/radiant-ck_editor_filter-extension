// Tables with columns that can be dragged to a width, a caption, and one of
// the site's own classes, from a menu. The menu also takes a table's own
// formatting out, so its class says how it looks. What CKEditor would change
// in a table's HTML is put right by tables.js.
import {
  Plugin, Command, TableColumnResize, TableCaption, UIModel, Collection, createDropdown, addListToDropdown
} from "ckeditor5"
import { RadiusTags } from "radiant_ck_editor_filter/radius_plugin"
import { tablesIn, tablesOut } from "radiant_ck_editor_filter/tables"

const HTML = "htmlTableAttributes"
// Attributes that say what a table or cell is, not how it looks.
const MEANING = /^(?:id|scope|headers|abbr|title|lang|dir|role|summary|(?:aria|data)-.+)$/

export class SiteTables extends Plugin {
  static get requires() { return [TableColumnResize, TableCaption, RadiusTags] }

  init() {
    const { editor } = this
    const { words = {}, styles = [] } = editor.config.get("siteTables") || {}
    Object.assign(this, { words, styles })

    const { processor } = editor.data
    const toView = processor.toView, toData = processor.toData
    processor.toView = (html) => toView.call(processor, tablesIn(html))
    processor.toData = (fragment) => tablesOut(toData.call(processor, fragment))

    editor.commands.add("siteTableStyle", new TableStyle(editor, styles))
    editor.commands.add("cleanTable", new CleanTable(editor))
    this.menu()
  }

  menu() {
    const { editor, words, styles } = this
    const style = editor.commands.get("siteTableStyle")
    editor.ui.componentFactory.add("siteTableStyle", (locale) => {
      const dropdown = createDropdown(locale), items = new Collection()
      const choice = (label, index) => {
        const model = new UIModel({ label, index, withText: true, role: "menuitemradio" })
        model.bind("isOn").to(style, "value", (value) => value === index)
        items.add({ type: "button", model })
      }
      if (styles.length) {
        choice(words.none, -1)
        styles.forEach(({ name }, index) => choice(name, index))
        items.add({ type: "separator" })
      }
      items.add({ type: "button", model: new UIModel({ label: words.clean, clean: true, withText: true }) })
      addListToDropdown(dropdown, items, { ariaLabel: words.style, role: "menu" })
      dropdown.buttonView.set({ withText: true, tooltip: words.style })
      dropdown.buttonView.bind("label").to(style, "value", (value) => styles[value]?.name || words.style)
      dropdown.bind("isEnabled").to(style, "isEnabled")
      dropdown.on("execute", ({ source }) => {
        if (source.clean) editor.execute("cleanTable")
        else editor.execute("siteTableStyle", source.index)
        editor.editing.view.focus()
      })
      return dropdown
    })
  }
}

function selectedTable(editor) {
  const { selection } = editor.model.document
  const element = selection.getSelectedElement()
  return element?.is("element", "table") ? element : selection.getFirstPosition().findAncestor("table")
}

const classesOf = (table) => table.getAttribute(HTML)?.classes || []

function setHtml(writer, element, name, given) {
  const kept = Object.fromEntries(Object.entries(given).filter(([, value]) => value && Object.keys(value).length))
  if (Object.keys(kept).length) writer.setAttribute(name, kept, element)
  else writer.removeAttribute(name, element)
}

// Which of the site's styles a table has: its place in the list, or -1.
// Classes that aren't in the list stay on the table.
class TableStyle extends Command {
  constructor(editor, styles) {
    super(editor)
    this.styles = styles
    this.listed = new Set(styles.flatMap((style) => style.classes))
  }

  refresh() {
    const table = selectedTable(this.editor)
    this.isEnabled = !!table
    const has = table ? classesOf(table) : []
    const matches = this.styles.filter(({ classes }) => classes.every((name) => has.includes(name)))
    const [best] = matches.sort((a, b) => b.classes.length - a.classes.length)
    this.value = this.styles.indexOf(best)
  }

  execute(index) {
    const table = selectedTable(this.editor)
    const others = classesOf(table).filter((name) => !this.listed.has(name))
    this.editor.model.change((writer) => setHtml(writer, table, HTML,
      { ...table.getAttribute(HTML), classes: [...this.styles[index]?.classes || [], ...others] }))
  }
}

// Takes out widths, borders, colours and the like, from the table, its
// columns, rows and cells. Classes stay, and so do the words' own.
class CleanTable extends Command {
  refresh() {
    this.isEnabled = !!selectedTable(this.editor)
  }

  execute() {
    const table = selectedTable(this.editor)
    this.editor.model.change((writer) => {
      this.clean(writer, table)
      for (const part of [...table.getChildren()]) {
        if (part.is("element", "tableColumnGroup")) writer.remove(part)
        if (!part.is("element", "tableRow")) continue
        this.clean(writer, part)
        for (const cell of part.getChildren()) this.clean(writer, cell)
      }
    })
  }

  clean(writer, element) {
    for (const [name, value] of [...element.getAttributes()]) {
      if (/^table(?:Cell)?Width$/.test(name) || (/^(?:col|row)span$/.test(name) && Number(value) === 1)) writer.removeAttribute(name, element)
      if (!/^html.+Attributes$/.test(name)) continue
      const attributes = Object.fromEntries(Object.entries(value.attributes || {}).filter(([one]) => MEANING.test(one)))
      setHtml(writer, element, name, { attributes, classes: value.classes })
    }
  }
}
