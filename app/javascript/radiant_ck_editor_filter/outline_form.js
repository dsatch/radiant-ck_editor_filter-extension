// Tags inside tags, in the editor: a card or label that says what the whole
// of it shows, and a dialog that draws each tag as a box, with what's between
// its opening and closing tags inside it, and a button to add something at
// each place it could go (Dean, 1 and 2 January 2027). HTML that's only how
// things look is hidden until it's asked for. The rules are in outline.js.
// Under the boxes is what visitors would see, drawn by the
// site (previews_controller.rb), and the code.
import { ModelLiveRange, View } from "ckeditor5"
import { tokenize, frameOf } from "radiant_ck_editor_filter/radius"
import { ORDERS } from "radiant_ck_editor_filter/forms"
import { isBlock } from "radiant_ck_editor_filter/extension_forms"
import { FormFields, make, field, newId } from "radiant_ck_editor_filter/form_fields"
import {
  outliner, readTree, writeTree, isNest, startingAt, moveLine, nextLine, removeLine, wrapLine, addLine, visible, typed, asText, TOP,
  shown, unitOf, dressOf, putAfter, putIn, takeOut, asList, alike, rename
} from "radiant_ck_editor_filter/outline"

const DRAWING = 400
// What a + button offers. Something that shows only sometimes is added first,
// and then has the condition put round it.
const GROUPS = ["show", "each", "go"]
// What can go round a box, by what it does.
const WRAPS = [["onlyIf", "if"], ["repeat", "each"], ["from", "go"], ["hideIt", "hide"]]
// HTML that isn't worth a mention.
const PLAIN = ["p", "li", "div", "span", "br"]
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

// The boxes themselves, which change a tree of their own.
class OutlineBox {
  constructor(outline, tree, around, element) {
    Object.assign(this, { outline, tree, around, element, forms: outline.forms, rules: outline.rules, words: outline.words, at: null, menu: "", old: [], html: remembered() })
    this.list = make("div", { className: "site-boxes" })
    this.undo = make("button", { type: "button", textContent: this.words.undo, disabled: true, onclick: () => this.back() })
    const tick = make("input", { type: "checkbox", checked: this.html, onchange: () => {
      this.html = tick.checked
      remember(this.html)
      this.menu = ""
      if (this.at && !this.html && !shown([this.find(this.at).node]).includes(this.find(this.at).node)) this.at = null
      this.draw()
    } })
    this.said = make("div")
    this.wrote = make("pre")
    this.codes = make("details", {}, make("summary", { textContent: this.forms.words.writes }), this.wrote)
    this.wrong = make("p", { className: "site-form-wrong" })
    this.wrong.setAttribute("role", "alert")
    this.preview = make("div", { className: "site-preview" }, make("b", { textContent: this.words.preview }), this.said)
    // The dialog takes Tab and the arrows for its own parts.
    this.element_ = make("div", {}, make("div", { className: "site-tools-row site-outline-top" }, this.undo, make("label", {}, tick, ` ${this.words.showHtml}`)),
      this.list, this.preview, this.codes, this.wrong)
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
        this.menu = ""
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
    if (this.at && !this.html && !shown([this.find(this.at).node]).includes(this.find(this.at).node)) this.at = null
    this.undo.disabled = !this.old.length
    this.menu = ""
    this.draw()
  }

  // A change to the tree. run gives the line to have open afterwards.
  change(run) {
    this.keep()
    const node = run()
    this.at = node ? this.pathOf(node) : null
    this.menu = ""
    this.draw(this.at ? `[data-line="${this.at}"]` : "button")
  }

  draw(focus) {
    this.fields?.stop()
    this.fields = null
    this.typing = null
    this.wrong.textContent = ""
    this.list.replaceChildren(...this.boxes(this.tree, this.around, ""))
    this.show()
    if (focus) this.list.querySelector(focus)?.focus()
    this.forms.editor.plugins.get("Dialog").view?.updatePosition()
    this.list.querySelector(".site-offers")?.scrollIntoView({ block: "nearest" })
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

  // What's inside a box, in boxes, with a place to add something between
  // each two and at the end.
  boxes(list, around, owner) {
    const { words, rules } = this, lines = shown(list, this.html), all = []
    lines.forEach((node, index) => {
      if (index) {
        const before = lines[index - 1]
        all.push(...this.adding(`before:${this.pathOf(node)}`, "site-gap", words.addHere, around, (made) =>
          this.html ? addLine(list, made, before) : putAfter(this.tree, before, made, node)))
      }
      all.push(this.box(node))
    })
    if (!lines.length) all.push(make("p", { className: "site-nothing", textContent: owner ? words.nothingInside : this.old.length || this.element ? words.removed : words.empty }))
    const label = !owner ? lines.length ? words.addBelow : words.addFirst : this.find(owner).found.job === "each" ? words.addEach : words.addInside
    const put = (made) => this.html ? addLine(list, made) : lines.length ? putAfter(this.tree, lines.at(-1), made) : putIn(list, made, owner ? this.find(owner).node : null)
    // Starting from nothing, there's only one thing to do.
    const only = !owner && !lines.length && !this.element && !this.old.length
    return [...all, ...this.adding(`end:${owner}`, "site-add", label, around, put, only)]
  }

  // A button to add something, and what there is to add once it's pressed.
  adding(name, className, label, around, put, open = false) {
    const isOpen = open || this.menu === name
    const button = make("button", { type: "button", className, onclick: () => { this.menu = this.menu === name ? "" : name; this.draw(`[data-tool="${name}"]`) } }, make("span", { textContent: label }))
    button.dataset.tool = name
    button.setAttribute("aria-expanded", isOpen)
    return [...(open ? [] : [button]), ...(isOpen ? [this.offers(around, put)] : [])]
  }

  box(node) {
    const path = this.pathOf(node), { around, found } = this.find(path), open = this.at === path
    const text = make("span")
    const button = make("button", { type: "button", className: "site-line", onclick: () => {
      this.at = open ? null : path
      this.menu = ""
      this.draw(`[data-line="${path}"]`)
    } }, text, make("code", { textContent: node.type === "tag" ? `r:${node.name}` : node.type === "html" ? `<${node.name}>` : "" }))
    button.dataset.line = path
    button.setAttribute("aria-expanded", open)
    this.write(text, node, found)
    return make("div", { className: `site-box site-box-${found.job}${open ? " site-box-open" : ""}` }, button, ...(open ? [this.tools(node, around, found)] : []),
      ...(found.children ? [make("div", { className: "site-inside" }, ...this.boxes(found.children, found.around, path))] : []))
  }

  write(text, node, found) {
    const { words } = this
    const job = { each: words.jobs.each, go: words.jobs.go, if: words.jobs.if, hide: words.jobs.hide, tag: words.jobs.tag, words: words.jobs.words }[found.job]
    const said = decoded(this.rules.say(node, found))
    const dress = this.html ? [] : dressOf(this.tree, node).filter(({ name }) => !PLAIN.includes(name)).map(({ name }) => words.html[name] || name)
    text.replaceChildren(...(job ? [make("b", { textContent: job }), " "] : []), job ? said : capital(said),
      ...(dress.length ? [make("small", { textContent: words.shownAs.replace("%{all}", () => dress.join(", ")) })] : []),
      ...(found.needs ? [make("small", { className: "site-line-wrong", textContent: words.misplaced.replace("%{place}", this.place(found.needs)) })] : []))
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

  // What can be done to the box that's open.
  tools(node, around, found) {
    const { words, tree, rules } = this
    const unit = this.html ? { ...this.find(this.at), node } : unitOf(tree, node)
    const tool = (name, onclick, disabled = false) => {
      const button = make("button", { type: "button", textContent: words[name], onclick, disabled })
      button.dataset.tool = name
      return button
    }
    const round = rules.offers(around, true), wraps = WRAPS.map(([name, job]) => [name, round.filter((kind) => kind.job === job)]).filter(([, kinds]) => kinds.length)
    const menus = [...wraps.map(([name]) => name), ...(this.html ? ["roundHtml"] : [])].map((name) => {
      const button = tool(name, () => { this.menu = this.menu === name ? "" : name; this.draw(`[data-tool="${name}"]`) })
      button.setAttribute("aria-expanded", this.menu === name)
      return button
    })
    const wrap = (made) => () => this.change(() => {
      const outer = made(), inside = rules.look(outer, around)
      if (!this.html && inside.job === "each" && listable(unit)) unit.list[unit.list.indexOf(unit.node)] = asList(outer, inside.children, unit.node)
      else wrapLine(unit.list, unit.node, outer)
      return outer
    })
    const chosen = wraps.find(([name]) => name === this.menu)?.[1]
    const choices = chosen ? chosen.map((kind) => choice(kind.words.name, wrap(() => rules.make(kind))))
      : this.menu === "roundHtml" ? HTML.filter((name) => !["words", "br"].includes(name)).map((name) => choice(capital(words.html[name]), wrap(() => rules.makeHtml(name)))) : []
    const move = (step) => () => this.change(() => { moveLine(unit.list, unit.node, step, this.html); return node })
    const take = (keeping) => () => this.change(() => this.html ? removeLine(unit.list, node, keeping) : takeOut(tree, node, keeping))
    const holds = found.children && shown(found.children, this.html).length
    return make("div", { className: "site-tools" }, ...this.choices(node, around, found), ...this.dress(node),
      make("div", { className: "site-tools-row" }, ...menus),
      ...(choices.length ? [make("div", { className: "site-offers" }, make("div", { className: "site-tools-row" }, ...choices))] : []),
      make("div", { className: "site-tools-row" },
        tool("up", move(-1), !nextLine(unit.list, unit.node, -1, this.html)), tool("down", move(1), !nextLine(unit.list, unit.node, 1, this.html)),
        ...(holds ? [tool("keep", take(found.children)), tool("removeAll", take())] : [tool("remove", take())])))
  }

  // What kind of list it's shown as, or what kind of HTML a box is.
  dress(node) {
    const { words } = this
    const one = this.html ? node : dressOf(this.tree, node).find(({ name }) => ["ul", "ol"].includes(name)), names = one && alike(one)
    if (!names) return []
    const select = make("select", { id: newId("dress") }, ...names.map((name) => make("option", { value: name, textContent: capital(words.html[name]) })))
    select.value = one.name
    select.onchange = () => this.change(() => { rename(one, select.value); return node })
    return [field(select, words.kindOfHtml)]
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

  // What can be added at a place, by what it does.
  offers(around, put) {
    const { words, rules } = this
    const add = (make) => () => this.change(() => {
      const node = make(), found = rules.look(node, around)
      if (!this.html && found.job === "each") {
        const link = rules.offers(found.around).find(({ name }) => name === "link")
        put(asList(node, found.children, ...(link ? [rules.make(link)] : [])))
      } else put(node)
      return node
    })
    const all = rules.offers(around)
    const own = choice(words.ownWords, add(() => ({ type: "text", text: words.newWords })))
    const groups = GROUPS.map((job) => [job, [...all.filter((kind) => kind.job === job).map((kind) => choice(kind.words.name, add(() => rules.make(kind)))), ...(job === "show" ? [own] : [])]])
    if (this.html) groups.push(["html", HTML.filter((name) => name !== "words").map((name) => choice(capital(words.html[name]), add(() => rules.makeHtml(name))))])
    return make("div", { className: "site-offers" },
      make("p", { textContent: around.unknown ? words.unknown : words.spot.replace("%{place}", this.place(around.places.at(-1))) }),
      ...groups.flatMap(([job, ours]) => ours.length ? [make("h4", { textContent: words.groups[job] }), make("div", { className: "site-tools-row" }, ...ours)] : []))
  }
}

const choice = (textContent, onclick) => make("button", { type: "button", textContent, onclick })

// Whether something can have a list round it where it is.
const listable = ({ node, owner }) => node.name !== "li" && !(owner?.type === "html" && !["li", "div", "section", "article", "blockquote", "fieldset"].includes(owner.name))

// Whether somebody wants the HTML shown, kept in their browser.
const HTML_SHOWN = "radiant-ck-editor-html"
const remembered = () => { try { return localStorage.getItem(HTML_SHOWN) === "yes" } catch { return false } }
const remember = (shown) => { try { localStorage.setItem(HTML_SHOWN, shown ? "yes" : "no") } catch { /* not allowed */ } }
