// Tags inside tags, in the editor: a card or label that says what the whole
// of it shows, and a box with its outline, a line for each tag, to change,
// add to, put things round, move and remove (Dean, 1 January 2027). The
// rules are in outline.js. Under it is what visitors would see, drawn by the
// site (previews_controller.rb), and the code.
import { ModelLiveRange, View } from "ckeditor5"
import { tokenize, frameOf } from "radiant_ck_editor_filter/radius"
import { ORDERS } from "radiant_ck_editor_filter/forms"
import { isBlock } from "radiant_ck_editor_filter/extension_forms"
import { FormFields, make } from "radiant_ck_editor_filter/form_fields"
import {
  outliner, readTree, writeTree, isNest, startingAt, moveLine, removeLine, wrapLine, addLine, visible, typed, asText, TOP
} from "radiant_ck_editor_filter/outline"

const DRAWING = 400
const GROUPS = ["show", "go", "each", "if", "hide"]
const HTML = ["words", "br", "ul", "li", "p"]
const decoded = (text) => { const box = document.createElement("textarea"); box.innerHTML = text; return box.value }

export class SiteOutline {
  constructor(forms, { kinds, names, lists }, previewUrl) {
    Object.assign(this, { forms, previewUrl, editor: forms.editor, radius: forms.radius, words: forms.words.outline })
    this.found = new Map()
    this.rules = outliner({
      kinds, names, lists, title: (id) => forms.title(id),
      words: { ...this.words, orders: { values: ORDERS, said: forms.words.sorted } }
    })
  }

  // The code as a tree, if it's worth an outline. Who sees a part of a page
  // is a frame instead (frames_plugin.js).
  read(code) {
    if (this.found.has(code)) return this.found.get(code)
    const tree = this.treeOf(code)
    const good = tree && isNest(tree) && !frameOf(code.match(/^\s*(<[^>]*>)/)?.[1] || "") ? tree : null
    if (this.found.size > 500) this.found.clear()
    this.found.set(code, good)
    return good
  }
  treeOf(code) {
    const tree = code.length <= 6000 && readTree(tokenize(code))
    return tree && writeTree(tree) === code ? tree : null
  }

  around(element) {
    return element ? startingAt(this.rules, this.radius.scan(element.root).around.get(element) || []) : TOP
  }

  // What its card or label says.
  shown(code, element) {
    const tree = this.read(code)
    if (!tree) return null
    const { steps, shows } = this.rules.summary(tree, this.around(element))
    const { jobs } = this.words, few = (all, most) => all.length > most ? [...all.slice(0, most), "…"] : all
    const words = steps.map(([job, said], at) => job === "go" ? said : at || job === "tag" ? `${jobs[job].toLowerCase()} ${said}` : `${jobs[job]} ${said}`)
    const showing = shows.length && this.words.shows.replace("%{all}", () => few(shows, 4).join(", "))
    const short = element.is("element", "radiusTag") && !isBlock(code)
    if (short) return { name: this.words.card, about: capital([...few(words, 3), ...few(shows, 2)].join(", ")), short: true }
    const [first = this.words.card, ...rest] = words
    return { name: decoded(capital(first)), about: decoded([...few(rest, 3), showing].filter(Boolean).join("; ")), short: false }
  }

  // Opens a card or label, or a new outline, with given code from a form that
  // has more to be done to it. False if it isn't one.
  open(element = null, given = null) {
    const { editor, radius, forms, words } = this, { model } = editor
    const code = element ? forms.codeOf(element) : ""
    if (!given && element && !this.read(code)) return false
    const place = ModelLiveRange.fromRange(model.document.selection.getFirstRange())
    const gone = () => element && (!element.root.rootName || element.root.rootName === "$graveyard")
    const box = new OutlineBox(this, this.treeOf(given ?? code) || [], this.around(element), element)
    const inline = (text) => !isBlock(text) && (element ? element.is("element", "radiusTag") : Boolean(given))
    const finish = () => {
      const problem = box.problem()
      if (problem) return void (box.wrong.textContent = problem)
      const text = box.code()
      if (gone() || text === code) return true
      model.change((writer) => {
        if (!element) {
          if (place.root.rootName !== "$graveyard") writer.setSelection(place.toRange())
          return radius.add(text, { inline: inline(text) })
        }
        if (!text.trim()) return radius.removeWhole(element)
        // Still a card or label, or else whatever the code is now.
        if (this.read(text) || forms.knownIn(element)) return forms.replace(writer, element, text, inline(text))
        writer.setSelection(element, "on")
        radius.put(text)
      })
      return true
    }
    // The form that would write just these tags, if there's one to go back to.
    const simple = () => forms.knownAs(box.code().trim(), element)
    const less = () => {
      const found = simple(), range = place.toRange()
      if (!found) return
      editor.plugins.get("Dialog").hide()
      if (!element && range.root.rootName !== "$graveyard") model.change((writer) => writer.setSelection(range))
      forms.form(found.name, found.values, element)
    }
    radius.box({
      title: element ? words.edit : forms.words.forms.outline.name, content: box.view(editor.locale),
      save: element ? radius.words.save : radius.words.insertButton, finish,
      others: [
        { label: words.less, run: less, made: (button) => {
          box.changed = () => { button.isVisible = Boolean(simple()) }
          box.changed()
        } },
        { label: forms.words.editCode, run: () => forms.asCode(box.code(), element, place.toRange(), inline(box.code())) },
        ...(element ? [{ label: forms.words.remove, run: () => { if (!gone()) radius.removeWhole(element); return true } }] : [])
      ],
      closed: () => { forms.renamed = null; box.stop(); place.detach() }
    })
    forms.renamed = () => box.renamed()
    return true
  }
}

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)

// The outline itself, which changes a tree of its own.
class OutlineBox {
  constructor(outline, tree, around, element) {
    Object.assign(this, { outline, tree, around, element, forms: outline.forms, rules: outline.rules, words: outline.words, at: null, menu: "", old: [] })
    this.list = make("div")
    this.undo = make("button", { type: "button", textContent: this.words.undo, disabled: true, onclick: () => this.back() })
    this.said = make("div")
    this.wrote = make("pre")
    this.codes = make("details", {}, make("summary", { textContent: this.forms.words.writes }), this.wrote)
    this.wrong = make("p", { className: "site-form-wrong" })
    this.wrong.setAttribute("role", "alert")
    this.preview = make("div", { className: "site-preview" }, make("b", { textContent: this.words.preview }), this.said)
    // The dialog takes Tab and the arrows for its own parts.
    this.element_ = make("div", {}, this.list, make("div", { className: "site-tools-row" }, this.undo), make("br"), this.preview, this.codes, this.wrong)
    this.element_.addEventListener("keydown", (event) => { if (event.key !== "Escape") event.stopPropagation() })
    this.draw()
  }

  view(locale) {
    const view = new View(locale)
    view.setTemplate({ tag: "div", attributes: { class: ["ck", "radius-change", "site-form", "site-outline"] }, children: [this.element_] })
    view.focus = () => this.list.querySelector("button")?.focus()
    return view
  }

  stop() {
    clearTimeout(this.timer)
    this.asking?.abort()
    this.fields?.stop()
  }

  code() { return writeTree(this.tree) }

  // The line at a path of places in the lists, with the list it's in.
  find(path) {
    let list = this.tree, around = this.around, line = null
    for (const at of path.split(".").map(Number)) {
      if (line) [list, around] = [line.found.children, line.found.around]
      const node = list[at]
      line = { node, list, around, found: this.rules.look(node, around) }
    }
    return line
  }
  pathOf(node, list = this.tree, around = this.around, before = "") {
    for (const [at, one] of list.entries()) {
      if (one === node) return `${before}${at}`
      if (one.type === "space") continue
      const { children, around: within } = this.rules.look(one, around)
      const found = children && this.pathOf(node, children, within, `${before}${at}.`)
      if (found) return found
    }
    return null
  }

  // The first thing that isn't filled in.
  problem(list = this.tree, around = this.around) {
    for (const node of visible(list)) {
      const found = this.rules.look(node, around), key = node.type === "tag" && this.rules.unfilled(node, found)
      if (key) {
        this.at = this.pathOf(node)
        this.draw()
        return this.words.unfilled.replace("%{label}", found.kind.words.fields?.[key]?.label || key)
      }
      const inside = found.children && this.problem(found.children, found.around)
      if (inside) return inside
    }
    return null
  }

  // Before each change, to undo it.
  keep() {
    this.old.push(JSON.stringify([this.tree, this.at]))
    this.undo.disabled = false
  }
  back() {
    [this.tree, this.at] = JSON.parse(this.old.pop())
    this.undo.disabled = !this.old.length
    this.menu = ""
    this.draw()
  }

  draw(focus) {
    this.fields?.stop()
    this.fields = null
    this.typing = null
    this.wrong.textContent = ""
    const { tree, words } = this
    const lines = visible(tree).length ? [this.lines(tree, this.around)]
      : [make("p", { textContent: this.old.length || this.element ? words.removed : words.empty }), ...(this.element || this.old.length ? [] : [make("div", { className: "site-tools" }, ...this.offers(this.around, false, (node) => {
        this.keep()
        tree.push(node)
        this.at = "0"
      }))])]
    this.list.replaceChildren(...lines)
    this.show()
    if (focus) this.list.querySelector(focus)?.focus()
    this.forms.editor.plugins.get("Dialog").view?.updatePosition()
  }

  // The preview and the code, which follow each change.
  show() {
    const code = this.code()
    this.wrote.textContent = this.element?.root.rootName ? this.outline.radius.whole(this.element, code) : code
    this.codes.hidden = !code
    this.changed?.()
    this.preview.hidden = !code || !this.outline.previewUrl
    clearTimeout(this.timer)
    if (!this.preview.hidden && code !== this.drawn) this.timer = setTimeout(() => this.ask(code), this.drawn === undefined ? 0 : DRAWING)
  }

  async ask(code) {
    this.asking?.abort()
    const asking = this.asking = new AbortController(), { words } = this
    const tell = (text) => this.said.replaceChildren(make("p", { textContent: text }))
    this.drawn = code
    try {
      const response = await fetch(this.outline.previewUrl, {
        method: "POST", signal: asking.signal, credentials: "same-origin",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CSRF-Token": document.querySelector("meta[name=csrf-token]")?.content || "" },
        body: JSON.stringify({ code: this.outer(code) })
      })
      if (!response.ok) throw new Error(response.status)
      const { html, problem } = await response.json()
      if (asking.signal.aborted) return
      if (problem !== undefined) return tell(words.problem.replace("%{problem}", () => problem || words.failed))
      if (!new DOMParser().parseFromString(html, "text/html").body.textContent.trim() && !/<(img|video|audio|iframe|input)\b/i.test(html)) return tell(words.nothing)
      this.picture(html)
    } catch (error) {
      if (error.name !== "AbortError") tell(words.failed)
    }
  }

  // With the tags round it on the page, which say where it is.
  outer(code) {
    const tags = this.element ? this.outline.radius.scan(this.element.root).around.get(this.element) || [] : []
    return tags.join("") + code + tags.map((tag) => `</${tag.match(/^<(r:[^\s>]+)/)[1]}>`).reverse().join("")
  }

  // In a frame with nothing allowed: no scripts, forms or links away.
  picture(html) {
    const frame = make("iframe", { title: this.words.preview })
    frame.setAttribute("sandbox", "")
    const css = this.forms.editor.config.get("contentsCss")
    frame.srcdoc = `<base href="${location.origin}/">${css ? `<link rel="stylesheet" href="${new URL(css, location.href).href.replace(/"/g, "%22")}">` : ""}<style>body{margin:8px 12px;font:14px/1.5 sans-serif;background:#fff;color:#222}a{pointer-events:none}</style>${html}`
    this.said.replaceChildren(frame)
  }

  lines(list, around, before = "") {
    const ul = make("ul")
    list.forEach((node, at) => {
      if (node.type === "space") return
      const path = `${before}${at}`, found = this.rules.look(node, around), { words } = this
      const open = this.at === path
      const job = make("b", { textContent: words.jobs[found.job] }), text = make("span")
      const button = make("button", { type: "button", className: `site-line site-line-${found.job}`, onclick: () => {
        this.at = open ? null : path
        this.menu = ""
        this.draw(`[data-line="${path}"]`)
      } }, job, text)
      button.dataset.line = path
      button.setAttribute("aria-expanded", open)
      this.write(text, node, found)
      const inside = found.children && visible(found.children).length > 0
      ul.append(make("li", {}, button, ...(open ? [this.tools(node, list, around, found)] : []), ...(inside ? [this.lines(found.children, found.around, `${path}.`)] : [])))
    })
    return ul
  }

  write(text, node, found) {
    const { words } = this
    const wrong = (said) => make("small", { className: "site-line-wrong", textContent: said })
    text.replaceChildren(decoded(this.rules.say(node, found)),
      ...(found.needs ? [wrong(words.misplaced.replace("%{place}", this.place(found.needs)))] : []),
      ...(found.children && !visible(found.children).length ? [wrong(words.nothingInside)] : []))
  }

  // A place's name, such as "a group", from the words of a tag that goes there.
  place(name) {
    return this.words.places[name] || this.rules.place(name)
  }

  renamed() {
    for (const button of this.list.querySelectorAll("[data-line]")) {
      const { node, found } = this.find(button.dataset.line)
      this.write(button.querySelector("span"), node, found)
    }
    this.fields?.renamed()
  }

  tools(node, list, around, found) {
    const { words } = this
    const change = (run) => () => {
      this.keep()
      run()
      this.menu = ""
      this.draw(this.at ? `[data-line="${this.at}"]` : "button")
    }
    const lines = visible(list), holds = Boolean(found.children)
    const tool = (name, onclick, disabled = false) => {
      const button = make("button", { type: "button", textContent: words[name], onclick, disabled })
      button.dataset.tool = name
      return button
    }
    const menu = (name) => {
      const button = tool(name, () => { this.menu = this.menu === name ? "" : name; this.draw(`[data-tool="${name}"]`) })
      button.setAttribute("aria-expanded", this.menu === name)
      return button
    }
    const move = (step) => change(() => { moveLine(list, node, step); this.at = this.pathOf(node) })
    const take = (keeping) => change(() => { removeLine(list, node, keeping); this.at = null })
    const buttons = [
      holds ? menu("inside") : menu("after"), ...(holds ? [menu("after")] : []), menu("round"),
      tool("up", move(-1), lines[0] === node), tool("down", move(1), lines.at(-1) === node),
      ...(holds && visible(found.children).length ? [tool("keep", take(found.children)), tool("removeAll", take())] : [tool("remove", take())])
    ]
    const offered = {
      inside: () => this.offers(found.around, false, (made) => { this.keep(); addLine(found.children, made); this.at = this.pathOf(made) }),
      after: () => this.offers(around, false, (made) => { this.keep(); addLine(list, made, node); this.at = this.pathOf(made) }),
      round: () => this.offers(around, true, (made) => { this.keep(); wrapLine(list, node, made); this.at = this.pathOf(made) })
    }[this.menu]
    return make("div", { className: "site-tools" }, ...this.choices(node, around, found), make("div", { className: "site-tools-row" }, ...buttons), ...(offered ? offered() : []))
  }

  // The line's own fields. Typing in one changes the line without drawing
  // the rest again, so the cursor stays.
  choices(node, around, found) {
    const told = (run) => {
      if (this.typing !== node) this.keep()
      this.typing = node
      run()
      const now = this.rules.look(node, around)
      this.write(this.list.querySelector(`[data-line="${this.at}"] span`), node, now)
      this.show()
    }
    if (node.type === "text") {
      const given = { words: typed(node.text) }
      this.forms.lineFields = { fields: { words: { type: "text" } }, labels: { words: { label: this.words.wordsLabel } } }
      this.fields = new FormFields(this.forms, "line", given, () => told(() => { node.text = asText(given.words) || " " }))
      return [this.fields.element]
    }
    if (!found.kind || !found.steps || found.steps.length > 1) return []
    const { kind } = found, given = this.rules.values(node, found)
    if (!Object.keys(given).length) return []
    const opposite = kind.opposite && { condition: this.words.condition, ...this.ways(node, around, found) }
    if (opposite) given.not = given.not ? "not" : ""
    const was = structuredClone(given)
    this.forms.lineFields = { fields: kind.fields, labels: kind.words.fields || {}, not: opposite, lists: (key) => this.rules.choices(kind, key) }
    this.fields = new FormFields(this.forms, "line", given, () => {
      const key = Object.keys(given).find((one) => JSON.stringify(given[one]) !== JSON.stringify(was[one]))
      if (!key) return
      was[key] = structuredClone(given[key])
      told(() => this.rules.change(node, this.rules.look(node, around), key, given[key]))
    })
    this.fields.onSize = () => this.forms.editor.plugins.get("Dialog").view?.updatePosition()
    return [this.fields.element]
  }

  // A condition, and its opposite, in words.
  ways(node, around, found) {
    const say = (not) => {
      const copy = structuredClone(node)
      this.rules.change(copy, this.rules.look(copy, around), "not", not)
      return decoded(this.rules.say(copy, this.rules.look(copy, around)))
    }
    return { yes: say(false), no: say(true) }
  }

  // What can be added, by what it does.
  offers(around, round, put) {
    const { words, rules } = this
    const add = (node) => () => {
      put(node())
      this.menu = ""
      this.draw(`[data-line="${this.at}"]`)
    }
    const button = (label, node) => make("button", { type: "button", textContent: label, onclick: add(node) })
    const all = rules.offers(around, round)
    const html = HTML.filter((name) => !round || !["words", "br"].includes(name))
      .map((name) => button(name === "words" ? words.jobs.words : capital(words.html[name]), () => name === "words" ? { type: "text", text: words.newWords } : rules.makeHtml(name)))
    const note = round ? words.addRound : around.unknown ? words.unknown : words.addHere.replace("%{place}", this.place(around.places.at(-1)))
    return [
      make("p", { textContent: note }),
      ...GROUPS.flatMap((job) => {
        const ours = all.filter((kind) => kind.job === job)
        return ours.length ? [make("h4", { textContent: words.groups[job] }), make("div", { className: "site-tools-row" }, ...ours.map((kind) => button(kind.words.name, () => rules.make(kind))))] : []
      }),
      make("h4", { textContent: words.groups.html }), make("div", { className: "site-tools-row" }, ...html)
    ]
  }
}
