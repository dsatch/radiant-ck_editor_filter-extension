// Radius tags inside other Radius tags, as an outline (Dean, 1 January 2027):
// "go to the group: Committee", "its secretary", "show their phone number".
// There are hundreds of ways to put tags together, so there's no form for
// each. Instead each tag is described once, by what it does and where it
// takes you, and that says what fits inside it (lib/.../site_tags.rb).
//
// The code is read into a tree that writes back exactly the same code. Only
// what's changed is written afresh, so nothing the outline doesn't know of,
// such as another attribute, is lost.
//
// A node is one of:
//   tag    - name, attrs as [name, value], children (null for a single tag)
//   html   - name, children (null for one such as <br />)
//   text   - text, as it's written
//   space  - the spacing between the others, which isn't a line of its own
// open and close are kept as they were written until something changes.
//
// No imports, so it can be tested without a browser.

const VOID = new Set(["br", "hr", "img"])
const HTML = new Set([...VOID, "a", "abbr", "address", "article", "aside", "b", "big", "blockquote", "cite", "code", "dd", "del", "details", "div", "dl", "dt",
  "em", "fieldset", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6", "i", "ins", "legend", "li", "ol", "p", "section",
  "small", "span", "strong", "sub", "summary", "sup", "u", "ul"])
// Contact forms stay as code, and so do long texts, which are easier to
// write in the page itself.
const CODE = /^mailer(:|$)/
const LONGEST = 6000
const MOST = 100
const WORDS_TOGETHER = 15
const WORDS_IN_ALL = 50

const TAG = /^<r:([^\s>\/]+)([^>]*?)(\/?)>$/
const ATTRIBUTE = /\s*([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y

function attributes(text) {
  const found = []
  ATTRIBUTE.lastIndex = 0
  let end = 0
  for (let one; (one = ATTRIBUTE.exec(text)); end = ATTRIBUTE.lastIndex) found.push([one[1], one[2] ?? one[3]])
  return text.slice(end).trim() ? null : found
}

// The code as a tree, or nothing if it can't all be read. tokens are
// radius.js's.
export function readTree(tokens) {
  const top = [], open = [{ children: top }]
  for (const { type, text, name, closing, selfClosing } of tokens) {
    const into = open.at(-1).children
    if (type === "text") into.push(text.trim() ? { type: "text", text } : { type: "space", text })
    else if (type === "radius") {
      const end = text.match(/^<\/r:([^\s>]+)\s*>$/)
      if (end) {
        const one = open.pop()
        if (one.type !== "tag" || one.name !== end[1]) return null
        one.close = text
        continue
      }
      const [, name, given, single] = text.match(TAG) || []
      const attrs = name && !CODE.test(name) && attributes(given)
      if (!attrs) return null
      const node = { type: "tag", name, attrs, open: text, children: single ? null : [] }
      into.push(node)
      if (!single) open.push(node)
    } else if (type === "tag" && HTML.has(name)) {
      if (closing) {
        const one = open.pop()
        if (one.type !== "html" || one.name !== name) return null
        one.close = text
        continue
      }
      const alone = selfClosing || VOID.has(name)
      const node = { type: "html", name, open: text, children: alone ? null : [] }
      into.push(node)
      if (!alone) open.push(node)
    } else return null
  }
  return open.length === 1 ? top : null
}

const opening = ({ name, attrs, children }) =>
  `<r:${name}${attrs.map(([key, value]) => ` ${key}=${value.includes('"') ? `'${value}'` : `"${value}"`}`).join("")}${children ? "" : " /"}>`

export const writeTree = (nodes) => nodes.map((node) => {
  if (node.type === "text" || node.type === "space") return node.text
  const open = node.open ?? (node.type === "tag" ? opening(node) : `<${node.name}${node.children ? "" : " /"}>`)
  return node.children ? `${open}${writeTree(node.children)}${node.close ?? `</${node.type === "tag" ? `r:${node.name}` : node.name}>`}` : open
}).join("")

export const visible = (nodes) => nodes.filter(({ type }) => type !== "space")
const everyNode = (nodes) => nodes.flatMap((node) => [node, ...everyNode(node.children || [])])

// Whether a tree is worth an outline: tags inside a tag, or a list whose
// items a tag makes, without a lot of writing in it.
export function isNest(tree) {
  const [top, ...others] = visible(tree)
  if (!top?.children || others.length || !["tag", "html"].includes(top.type)) return false
  const all = everyNode(tree)
  if (all.length > MOST * 2 || visible(all).length > MOST) return false
  const words = all.filter(({ type }) => type === "text").map(({ text }) => text.trim().split(/\s+/).length)
  if (words.some((count) => count > WORDS_TOGETHER) || words.reduce((sum, count) => sum + count, 0) > WORDS_IN_ALL) return false
  if (top.type === "html") return /^(ul|ol|dl)$/.test(top.name) && top.children.some(({ type, children }) => type === "tag" && children)
  // A link's address can be a tag too.
  return everyNode(top.children).some(({ type, open }) => type === "tag" || (type === "html" && /<r:/.test(open)))
}

// Words as they're typed, and back. Other named characters stay as written.
export const typed = (text) => text.replace(/\s+/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
export const asText = (words) => words.replace(/&(?!#?\w+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const put = (text, given) => String(text ?? "").replace(/%\{(\w+)\}/g, (all, name) => given[name] ?? all)
const numbers = (text) => (text || "").match(/\d+/g)?.map(Number) || []
const FLIP = /(^|:)(if|unless)_([^:]*)$/
const flipped = (name) => name.replace(FLIP, (_all, before, kind, rest) => `${before}${kind === "if" ? "unless" : "if"}_${rest}`)

// How a date's format looks, such as August 2026 for %B %Y.
const DAY = { A: "Saturday", a: "Sat", B: "August", b: "Aug", d: "01", e: "1", m: "08", Y: "2026", y: "26", H: "09", I: "09", M: "30", p: "AM" }
const example = (format) => format.replace(/%(-?)(\w)/g, (all, short, one) => DAY[one] ? short ? DAY[one].replace(/^0/, "") : DAY[one] : all)

// The site's tags: each described one (kinds), and the names of any that
// could be taken for one (names). title gives a page's name, and lists what
// there is to choose from.
export function outliner({ kinds = [], names = [], words, lists = {}, title = String }) {
  const defined = new Set(names), byName = new Map(), patterns = []
  for (const kind of kinds) {
    if (kind.name.includes("%{")) patterns.push([new RegExp(`^${kind.name.replace(/%\{\w+\}/, "([^:]+)")}$`), kind])
    else byName.set(kind.name, kind)
  }
  const endings = new Map()
  for (const name of names) {
    const last = name.slice(name.lastIndexOf(":") + 1)
    endings.set(last, [...(endings.get(last) || []), name])
  }

  // Which of the site's tags a name means, inside others, as Radius finds it
  // (Radius::Context#qualified_tag_name): the one with the most in common
  // with the names round it.
  function resolve(stack, name) {
    const nesting = stack.at(-1) === name ? stack : [...stack, name]
    const whole = nesting.join(":")
    if (defined.has(whole)) return whole
    let best = null, most = 0
    for (const one of endings.get(name) || []) {
      const parts = one.split(":")
      let score = 0, value = 1
      for (let at = nesting.length - 1; at >= 0; at--, value *= 0.1) {
        if (nesting[at] === parts.at(-1)) {
          score += value
          parts.pop()
        }
      }
      if (!parts.length && score >= most) [best, most] = [one, score]
    }
    return best
  }

  // The description of a tag. An unless_ tag has its if_ one's.
  function described(name) {
    if (!name) return null
    const kind = byName.get(name)
    if (kind) return { kind }
    const other = FLIP.test(name) && byName.get(flipped(name))
    if (other?.opposite) return { kind: other, not: true }
    for (const [pattern, one] of patterns) {
      const found = name.match(pattern)
      if (found && choices(one, named(one))?.some(([value]) => value === found[1])) return { kind: one, role: found[1] }
    }
    return null
  }
  const named = (kind) => Object.keys(kind.fields).find((key) => kind.fields[key].type === "name")
  const choices = (kind, key) => kind.fields[key].list && (lists[kind.fields[key].list] || []).map(([value, ...more]) => [String(value), ...more])

  // What a node is, where it is: around has the names of the tags it's in
  // (stack) and the places they go to. A name such as parent:title is a step
  // for each part.
  function look(node, around) {
    if (node.type === "text") return { job: "words", said: node.text, around, children: null }
    if (node.type === "html") return { job: "html", around, children: node.children }
    const stack = [...around.stack], steps = []
    const parts = node.name.split(":")
    parts.forEach((part, at) => {
      const name = resolve(stack, part)
      stack.push(part)
      const found = described(name)
      if (found && (at === parts.length - 1 || found.kind.job !== "show" || at === 0)) steps.push({ ...found, at })
    })
    const last = steps.at(-1)
    const known = last && last.at === parts.length - 1
    if (!known) {
      // It might be one that works somewhere else.
      const elsewhere = kinds.find((kind) => kind.in && kind.in !== "page" && kind.write === node.name)
      const needs = elsewhere && !around.places.includes(elsewhere.in) && !around.unknown ? elsewhere.in : null
      return { job: needs ? elsewhere.job : "tag", needs, kind: elsewhere,
        around: { stack, places: around.places, unknown: true, whose: null }, children: node.children }
    }
    const { kind, not, role } = last
    const places = [...around.places, ...steps.map((step) => step.kind.to).filter(Boolean)]
    const before = [...around.places, ...steps.slice(0, -1).map((step) => step.kind.to).filter(Boolean)]
    const needs = kind.in && !before.includes(kind.in) && !around.unknown && kind.in !== "page" ? kind.in : null
    // Whose pages, and the like, are inside: a page by its number, null for
    // what was last gone to, and nothing on the page itself.
    const page = Object.keys(kind.fields).find((key) => kind.fields[key].type === "page")
    const whose = !steps.some((step) => step.kind.to) ? around.whose : steps.length === 1 && kind.to === "page" && page ? numbers(attr(node, attrOf(kind, page)))[0] || null : null
    const found = { whose: around.whose, job: (node.children ? steps[0] : last).kind.job, kind, not: Boolean(not), role, steps, needs, around: { stack, places, unknown: around.unknown, whose }, children: node.children }
    // Two that go together are one line.
    const only = kind.with && node.children && visible(node.children)
    if (only?.length === 1 && only[0].type === "tag" && only[0].name === kind.with) {
      const inner = look(only[0], found.around)
      Object.assign(found, { inner: only[0], children: only[0].children, around: inner.around, job: kind.job_with || kind.job })
    }
    // A tag round words alone that can be written without them.
    if (kind.fields.words?.type === "inside" && (!node.children || visible(node.children).every(({ type }) => type === "text"))) {
      Object.assign(found, { children: null, wordy: true })
    }
    return found
  }

  const attr = (node, name) => node?.attrs.find(([key]) => key === name)?.[1]
  const attrOf = (kind, key) => kind.fields[key].attr || key
  const holder = (node, found, field) => field.of === "with" ? found.inner : node

  // A line's choices as they are now, and the fields to change them with.
  function values(node, found) {
    const given = {}
    if (!found.kind || found.steps?.length > 1) return given
    for (const [key, field] of Object.entries(found.kind.fields)) {
      const one = holder(node, found, field), value = attr(one, attrOf(found.kind, key))
      if (field.of === "with" && !one) continue
      if (field.type === "inside") {
        if (found.wordy) given[key] = typed((node.children || []).map(({ text }) => text).join("")).trim()
      } else if (field.type === "name") given[key] = found.role
      else if (field.type === "page") given[key] = numbers(value)[0] || null
      else if (field.type === "pages") given[key] = numbers(value)
      else if (field.type === "order") given[key] = attr(one, "by") || attr(one, "order") ? `${attr(one, "by") || ""} ${attr(one, "order") || "asc"}`.trim() : ""
      else given[key] = value ?? field.start ?? ""
    }
    if (found.kind.opposite) given.not = found.not
    return given
  }

  // Changes one choice, and writes only its part afresh.
  function change(node, found, key, value) {
    const field = key === "not" ? { type: "not" } : found.kind.fields[key]
    const one = holder(node, found, field)
    const set = (name, to) => {
      const at = one.attrs.findIndex(([given]) => given === name)
      if (to === "" || to === null) { if (at >= 0) one.attrs.splice(at, 1) }
      else if (at >= 0) one.attrs[at] = [name, String(to)]
      else one.attrs.push([name, String(to)])
    }
    delete one.open
    if (field.type === "not" || field.type === "name") {
      delete one.close
      one.name = field.type === "not" ? (FLIP.exec(one.name)[2] === "unless") === Boolean(value) ? one.name : flipped(one.name)
        : put(found.kind.write, { [key]: value })
    } else if (field.type === "inside") {
      one.children = value.trim() ? [{ type: "text", text: asText(value) }] : null
      delete one.close
    } else if (field.type === "order") {
      const [by, direction] = value.split(" ")
      set("by", by || "")
      set("order", direction || "")
    } else if (field.type === "pages") set(attrOf(found.kind, key), value.join(field.join || "; "))
    else {
      set(attrOf(found.kind, key), value)
      for (const other of value ? field.instead || [] : []) set(other, "")
    }
  }

  // A choice in words.
  function phrase(kind, key, node, found, given) {
    const field = kind.fields[key], { said = {}, options = {}, blank = "" } = kind.words.fields?.[key] || {}
    const value = given[key]
    const inPlace = (text) => put(typeof said === "string" ? said : said.value || "%{value}", { value: text })
    const other = (field.instead || []).map((name) => attr(holder(node, found, field), name)).find(Boolean)
    if (field.type === "page") return value ? inPlace(title(value)) : other ? inPlace(other) : blank || words.choose
    if (field.type === "pages") return value?.length ? inPlace(value.map(title).join(", ")) : other ? inPlace(other) : words.choose
    if (field.type === "order") {
      const at = words.orders.values.indexOf(value)
      return at < 0 ? `by="${value}"` : words.orders.said[at]
    }
    if (value === "" || value === null || value === undefined) return said.blank ?? blank
    if (field.options) return said[value] ?? options[value] ?? inPlace(example(value))
    const choice = field.list && choices(kind, key)?.find(([one]) => one === String(value))
    return inPlace(field.list ? choice ? choice[1] : put(words.gone, { value }) : value)
  }

  // What a line says, after its job.
  function say(node, found = look(node, TOP)) {
    if (node.type === "text") return `“${typed(node.text).trim()}”`
    if (node.type === "html") {
      const link = node.name === "a" && node.open?.match(/href\s*=\s*("[^"]*"|'[^']*')/i)?.[1].slice(1, -1)
      return link ? put(words.link_to, { address: /^<r:(url|path)\s*\/>$/.test(link) ? words.it : link }) : words.html[node.name] || node.name
    }
    if (found.needs && !found.steps) return put(found.kind.words.said, {})
    if (!found.kind || !found.steps) return node.open?.replace(/^<r:|\s*\/?>$/g, "") ?? node.name
    const steps = found.steps.map(({ kind, not, role }, at) => {
      const many = found.steps.length > 1, given = many ? {} : values(node, found)
      const fill = (key) => key === "whose" ? at || found.whose === null ? words.it : found.whose ? title(found.whose) : words.this_page : key === named(kind) ? phrase(kind, key, node, found, { [key]: role }) : many ? null : phrase(kind, key, node, found, given)
      return said(kind, not, fill, at === found.steps.length - 1 ? found : null)
    })
    return [steps.join(", "), extra(node, found)].filter(Boolean).join(" ")
  }
  function said(kind, not, fill, found) {
    const its = kind.words
    const text = not ? its.said_not || its.said : found?.inner && its.said_with ? its.said_with : found?.children && !found.inner && its.said_round ? its.said_round : its.said
    // Of a tag with others in its name, such as group:name, only what's known.
    return String(text || its.name).replace(/([:,]?\s*)%\{(\w+)\}/g, (all, before, key) => {
      const known = kind.fields[key] || key === "whose" ? fill(key) : all
      return known === null ? "" : known === all ? all : `${before}${known}`
    })
  }

  // Attributes the line has no field for, which are kept.
  function extra(node, found) {
    const shown = (of) => found.steps.length > 1 ? [] : Object.entries(found.kind.fields).filter(([, field]) => (field.of === "with") === of)
      .flatMap(([key, { type, instead = [] }]) => type === "order" ? ["by", "order"] : [attrOf(found.kind, key), ...instead])
    const rest = (one, of) => one ? one.attrs.filter(([name]) => !shown(of).includes(name)) : []
    const all = [...rest(node, false), ...rest(found.inner, true)]
    return all.length ? `(${all.map(([name, value]) => `${name}="${value}"`).join(" ")})` : ""
  }

  // The fields still to be filled in.
  function unfilled(node, found) {
    if (!found.kind || !found.steps || found.steps.length > 1) return null
    const given = values(node, found)
    return Object.entries(found.kind.fields).find(([key, { required, instead = [] }]) =>
      required && !(Array.isArray(given[key]) ? given[key].length : given[key]) && !instead.some((name) => attr(node, name)))?.[0] || null
  }

  // What can go in at a place, or round a line there.
  function offers(around, round = false) {
    const here = around.places.at(-1)
    return kinds.filter((kind) => {
      if (round ? kind.job === "show" : kind.job === "hide") return false
      if (kind.offer === false || (kind.inside && !kind.inside.some((name) => `:${around.stack.join(":")}:`.includes(`:${name}:`)))) return false
      if (kind.in && kind.in !== here && !(around.unknown && kind.in === "page")) return false
      // Going elsewhere would change what the line inside means.
      if (round && kind.to && kind.to !== here && here !== "page") return false
      const parts = written(kind).split(":"), last = parts.pop()
      return resolve([...around.stack, ...parts], last) !== null
    })
  }
  // A tag's name as it goes in, with the first choice for one such as an officer's.
  const written = (kind) => {
    const key = named(kind)
    return key ? put(kind.write, { [key]: choices(kind, key)?.[0]?.[0] ?? "" }) : kind.write
  }

  function make(kind) {
    const attrs = [], inner = []
    for (const [key, { type, start, of }] of Object.entries(kind.fields)) {
      if (start === undefined || type === "inside" || type === "name") continue
      const [by, direction] = type === "order" ? start.split(" ") : []
      ;(of === "with" ? inner : attrs).push(...(type === "order" ? (by ? [["by", by], ["order", direction]] : []) : start === "" ? [] : [[attrOf(kind, key), String(start)]]))
    }
    const node = { type: "tag", name: named(kind) ? written(kind) : kind.write, attrs, children: kind.job === "show" && !kind.with ? null : [] }
    if (kind.with) node.children.push({ type: "tag", name: kind.with, attrs: inner, children: kind.job === "show" ? null : [] })
    return node
  }
  const makeHtml = (name) => ({ type: "html", name, children: VOID.has(name) ? null : [] })

  // A nest in a few words, for its card or label: where it goes first, then
  // what else it does and shows.
  function summary(tree, around = TOP) {
    const steps = [], shows = []
    const visit = (nodes, where) => visible(nodes).forEach((node) => {
      const found = look(node, where)
      if (found.whose) found.whose = null // said already, in the same few words
      if (found.job === "show") shows.push(say(node, found))
      else if (!["words", "html"].includes(found.job)) steps.push([found.job, say(node, found)])
      else if (node.type === "html" && node.name === "a") shows.push(say(node, found))
      if (found.children && found.job !== "hide") visit(found.children, found.around)
    })
    visit(tree, around)
    return { steps, shows: [...new Set(shows)] }
  }

  // A place's name, such as "a group", from a tag that goes there.
  const place = (name) => kinds.find((kind) => kind.to === name && kind.words.place)?.words.place || name

  return { look, say, values, change, offers, make, makeHtml, summary, unfilled, resolve, choices, place }
}

// Where an outline starts: on the page itself.
export const TOP = { stack: [], places: ["page"], unknown: false }

// Where the tags round a nest, as they're written, leave it.
export function startingAt(outline, tags) {
  return tags.reduce((around, text) => {
    const [node] = readTree([{ type: "radius", text: text.replace(/\s*>$/, " />") }]) || []
    return node ? outline.look({ ...node, children: [] }, around).around : { ...around, unknown: true, whose: null }
  }, TOP)
}

// Changes to the lines of a tree. Each takes the list a line is in, its
// children's or the whole outline's, and the line.
const isSpace = (node) => node?.type === "space"
export function moveLine(list, node, step, html = true) {
  const other = nextLine(list, node, step, html)
  if (!other) return false
  const [one, two] = [list.indexOf(node), list.indexOf(other)]
  ;[list[one], list[two]] = [other, node]
  return true
}
// Hidden HTML with nothing in it to see, such as a new line, is passed over.
export function nextLine(list, node, step, html = true) {
  const lines = visible(list).filter((one) => html || one === node || shown([one]).length), other = lines[lines.indexOf(node) + step]
  return other || null
}
export function removeLine(list, node, keeping = null) {
  const at = list.indexOf(node)
  const inside = keeping ? keeping.slice(isSpace(keeping[0]) ? 1 : 0, isSpace(keeping.at(-1)) ? -1 : undefined) : []
  list.splice(at, 1, ...inside)
  if (!inside.length && isSpace(list[at - 1]) && (isSpace(list[at]) || at === list.length)) list.splice(at - 1, 1)
  else if (!inside.length && at === 0 && isSpace(list[0])) list.splice(0, 1)
}
export function wrapLine(list, node, outer) {
  list[list.indexOf(node)] = outer
  const inner = outer.children.find(({ type }) => type === "tag")
  ;(inner?.children || outer.children).push(node)
}
// Puts a line after another, or last, on a line of its own if the others are,
// or with a space after what it would run into.
export function addLine(list, node, after = null) {
  const lines = visible(list), between = list.find((one) => isSpace(one) && one.text.includes("\n"))
  const last = after || lines.at(-1)
  const at = last ? list.indexOf(last) + 1 : isSpace(list[0]) ? 1 : 0
  const shows = (one) => one?.type === "text" ? !/\s$/.test(one.text) : one?.type === "tag" && !one.children
  const space = last && (between ? between.text : node.type !== "html" && shows(last) && !(node.type === "text" && /^[\s,.;:]/.test(node.text)) ? " " : "")
  list.splice(at, 0, ...(space ? [{ type: "space", text: space }] : []), node)
}

// HTML that's only how things look is left out of the boxes until it's asked
// for (Dean, 2 January 2027), and looked after: what's added goes inside the
// same list item, and a list's bullets go when it does. A link or a picture
// is something to see, so it's always there.
const isQuiet = (node) => node?.type === "html" && !["a", "img"].includes(node.name)
const isList = (node) => node?.type === "html" && ["ul", "ol"].includes(node.name)
const WITHIN = /^(h[1-6]|b|big|cite|code|del|em|i|ins|legend|small|span|strong|sub|summary|sup|u)$/
const html = (name, ...children) => ({ type: "html", name, children })
const item = (node) => node.type === "html" && node.name === "li" ? node : html("li", node)

export const shown = (list, all = false) => visible(list).flatMap((node) => all || !isQuiet(node) ? [node] : shown(node.children || []))

// Each list a line is in, from the top, with what that list is inside.
function chainTo(list, node, owner = null) {
  for (const one of list) {
    if (one === node) return [{ list, node, owner }]
    const more = one.children && chainTo(one.children, node, one)
    if (more) return [{ list, node: one, owner }, ...more]
  }
  return null
}
function climb(tree, node, goes) {
  const chain = chainTo(tree, node)
  let at = chain.length - 1
  while (at > 0 && isQuiet(chain[at].owner) && goes(chain[at])) at--
  return chain[at]
}

// A line with the hidden HTML that's round it alone, which goes where it goes.
export const unitOf = (tree, node) => climb(tree, node, ({ owner }) => shown([owner]).length === 1)

// The names of that HTML, from the outside in.
export function dressOf(tree, node) {
  const all = []
  for (const { owner } of chainTo(tree, node).reverse()) {
    if (!isQuiet(owner) || shown([owner]).length !== 1) break
    all.unshift(owner)
  }
  return all
}

// Puts something after a line, or between it and the next one.
export function putAfter(tree, node, made, next = null) {
  const own = chainTo(tree, node).at(-1)
  if (next && own.list.includes(next)) return addLine(own.list, isList(own.owner) ? item(made) : made, node)
  const block = made.type === "html" && made.name !== "br"
  const place = climb(tree, node, ({ owner, node: one }) => (isList(owner) && one.type !== "html") || (WITHIN.test(owner.name)) || (block && owner.name === "p"))
  addLine(place.list, made, place.node)
}

// Puts something in a box with nothing in it to see.
export function putIn(list, made, owner = null) {
  const [one, ...more] = visible(list)
  if (isQuiet(one) && one.children && !more.length && !shown([one]).length) return putIn(one.children, made, one)
  addLine(list, isList(owner) ? item(made) : made)
}

// Takes a line out, and then any hidden HTML left with nothing in it.
export function takeOut(tree, node, keeping = null) {
  const chain = chainTo(tree, node)
  removeLine(chain.at(-1).list, node, keeping)
  for (let at = chain.length - 1; at > 0 && isQuiet(chain[at].owner) && !shown([chain[at].owner]).length; at--) removeLine(chain[at - 1].list, chain[at].owner)
}

// Something for each page, and the like, as a list with bullets. inside is
// the list its items go in.
export function asList(node, inside, ...first) {
  const at = inside.length ? inside.splice(0) : first
  inside.push(html("li", ...at))
  return html("ul", node)
}

// The kinds of HTML one can be changed to, keeping its class.
const ALIKE = [["ul", "ol"], ["p", "div", "h1", "h2", "h3", "h4"]]
export const alike = (node) => node.type === "html" && ALIKE.find((names) => names.includes(node.name)) || null
export function rename(node, name) {
  node.open = node.open?.replace(/^<\w+/, `<${name}`)
  delete node.close
  node.name = name
}
