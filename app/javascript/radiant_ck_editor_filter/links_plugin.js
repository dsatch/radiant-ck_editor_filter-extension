// Links in the editor: Radius tags in a link's address are shown and typed
// as they're written, and, where the site can search its pages, the link
// form has a list to choose one from.
//
// The pages come from an address that answers ?q= with JSON, as the Page
// Finder extension's does: { pages: [{ id, title, path, href, status }] }.
// The href is what the link is given, such as
// <r:find id='12'><r:path/></r:find>, which still works when the page moves.
// The status is there for a page that isn't published.
//
// CKEditor has a list of bookmarks here, but no way to search one, so this
// adds to its LinkUI's own methods (_create..., _hideUI). Check them when
// CKEditor is updated.
import { Plugin, LinkUI, LabeledFieldView, createLabeledInputText, ButtonView, View, IconDocument } from "ckeditor5"
import { attributeTokens, writtenTags } from "radiant_ck_editor_filter/radius"
import { withoutHost } from "radiant_ck_editor_filter/paste"

const PAGE = /<r:find id=(["'])(\d+)\1\s*><r:(?:path|url)\s*\/><\/r:find>/
const WAIT = 250

export class SiteLinks extends Plugin {
  static get requires() { return [LinkUI] }

  init() {
    const { words = {}, pagesUrl, absolute, hosts = [] } = this.editor.config.get("siteLinks") || {}
    // The site's own, which links to its pages go without, unless they're absolute.
    this.hosts = absolute ? [] : [location.host, ...hosts]
    Object.assign(this, { words, pagesUrl, absolute, pages: new Map(), ui: this.editor.plugins.get(LinkUI) })
    this.tags()
    if (pagesUrl) this.provider()
  }

  destroy() {
    clearTimeout(this.timer)
    this.asking?.abort()
    super.destroy()
  }

  // The editor's text has tokens for the tags in an address (radius.js).
  tags() {
    this.editor.commands.get("link").on("execute", (_event, given) => {
      if (typeof given[0] === "string") given[0] = attributeTokens(withoutHost(given[0], this.hosts))
    }, { priority: "highest" })
    after(this.ui, "_createFormView", (form) => {
      form.urlInputView.fieldView.on("set:value", (event, _name, value) => {
        if (typeof value === "string") event.return = writtenTags(value)
      })
    })
  }

  provider() {
    const { ui, words } = this
    const provider = {
      label: words.page,
      order: -1,
      getListItems: () => [],
      getItem: (href) => this.about(href),
      navigate: ({ page }) => {
        if (page?.path) window.open(page.path, "_blank", "noopener")
        return true
      }
    }
    ui.registerLinksListProvider(provider)
    after(ui, "_createLinkProviderItemsView", (view, given) => {
      if (given === provider) this.search(view)
    })
  }

  // What's said of a link that's in the text: its page's title.
  about(href) {
    const address = writtenTags(href)
    if (address === href) return null
    const id = Number(address.match(PAGE)?.[2])
    if (!id) return { href, label: address }
    if (!this.pages.has(id)) this.lookUp(id, href)
    const page = this.pages.get(id)
    const label = page ? page.title : (page === null ? this.words.missing : this.words.numbered).replace("%{id}", id)
    return { href, label, page, icon: IconDocument, tooltip: page?.path }
  }

  async lookUp(id, href) {
    this.pages.set(id, undefined)
    try {
      const page = (await this.ask(id)).find((one) => one.id === id) || null
      this.pages.set(id, page)
    } catch {
      return void this.pages.delete(id)
    }
    if (this.editor.state === "destroyed") return
    const command = this.editor.commands.get("link")
    // Has the label written again, now there's a title for it.
    if (command.value === href) command.fire("change:value", "value", href, href)
  }

  async ask(query, signal) {
    const url = new URL(this.pagesUrl, location.origin)
    url.searchParams.set("q", query)
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal })
    if (!response.ok) throw new Error(response.status)
    const { pages } = await response.json()
    for (const page of pages) this.pages.set(page.id, page)
    return pages
  }

  // The box to type in, above the list.
  search(view) {
    const { words } = this
    const field = new LabeledFieldView(this.editor.locale, createLabeledInputText)
    field.set({ label: words.search, class: "ck-labeled-field-view_full-width site-page-search" })
    view.emptyListPlaceholder = words.hint
    view.children.add(field, 1)
    view._focusables.add(field, 0)
    view.once("render", () => {
      view.focusTracker.add(field.element)
      field.fieldView.element.addEventListener("keydown", (event) => {
        if (!["Enter", "ArrowDown"].includes(event.key) || event.isComposing) return
        event.preventDefault()
        if (view.hasItems) view.listView.focus()
      })
    })
    field.fieldView.on("input", () => {
      clearTimeout(this.timer)
      this.asking?.abort()
      const query = field.fieldView.element.value.trim()
      if (!query) return this.show(view, [], words.hint)
      this.timer = setTimeout(() => this.find(view, query), WAIT)
    })
  }

  async find(view, query) {
    const asking = this.asking = new AbortController()
    let pages = [], failed = false
    try {
      pages = await this.ask(query, asking.signal)
    } catch {
      failed = true
    }
    if (!asking.signal.aborted && this.editor.state !== "destroyed") this.show(view, pages, failed ? this.words.failed : this.words.none)
  }

  show(view, pages, otherwise) {
    view.emptyListPlaceholder = otherwise
    view.listChildren.clear()
    view.listChildren.addMany(pages.map((page) => this.row(page)))
    this.editor.ui.update() // the balloon's new size
  }

  row(page) {
    const { locale } = this.editor
    const button = new ButtonView(locale)
    button.set({ label: page.title, withText: true, class: "site-page" })
    const about = new View(locale)
    const text = page.status ? `${page.path} – ${page.status}. ${this.words.unpublished}` : page.path
    about.setTemplate({ tag: "span", attributes: { class: ["site-page-about"] }, children: [{ text }] })
    button.children.add(about)
    button.on("execute", () => this.choose(page))
    return button
  }

  // Links the words that are selected, or puts in the page's title.
  choose(page) {
    const { editor, ui } = this
    const typed = ui.formView.displayedTextInputView.fieldView.element.value
    const selected = ui.selectedLinkableText
    const text = typed && typed !== selected ? typed : selected === "" ? page.title : undefined
    const href = this.absolute && !/^[a-z][a-z0-9+.-]*:/i.test(page.href) ? `${location.origin}${page.href}` : page.href
    editor.execute("link", href, {}, text)
    ui._hideUI()
  }
}

// Does something with what a method makes, whenever it's called.
function after(object, name, change) {
  const original = object[name]
  object[name] = function (...given) {
    const made = original.apply(this, given)
    change(made, ...given)
    return made
  }
}
