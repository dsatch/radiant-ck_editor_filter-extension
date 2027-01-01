// Radius tags in CKEditor 5 (Dean, 21 and 31 December 2026). CKEditor 4 hid
// them and kept them where they were (protectedSource). CKEditor 5 rebuilds
// the text as its own document, which has no place for them, so here each
// goes in as an element of ours (<radius-tag>), shown as a solid label. A tag
// in a comment, which people used to hide it from CKEditor 4, is one too.
//
// Some CKEditor would still move, such as a loop around list items or table
// rows, and it drops some things it has no place for, such as a second
// picture in a figure. So what's in the text is compared before and after
// (contents), and the smallest part round what changed goes in whole, as a
// box of code (<radius-box>). Any text can be edited, and nothing's lost.
//
// A pair of tags round whole blocks that shows them only to some people
// (r:if_member) is a frame instead (<radius-frame>), and what's in it is
// edited as any text is.
//
// No imports, so it can be tested without a browser.

const RADIUS_TAG = /<\/?r:[^>]*>/g
// A comment, a Radius tag, an HTML tag (attribute values may hold Radius
// tags), text, or a < that starts none of them.
const TOKEN = /<!--[\s\S]*?-->|<\/?r:[^>]*>|<\/?[a-zA-Z][^\s\/>]*(?:\s+[^\s=\/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*\s*\/?>|[^<]+|</g

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"])
// Elements CKEditor writes under another name, and ones it adds or drops
// around tables, which don't change where a Radius tag sits.
const SAME = { b: "strong", i: "em", strike: "s", del: "s" }
const WRAPPERS = new Set(["tbody", "thead", "tfoot", "figure"])
// Where a Radius tag stands between blocks, as CKEditor puts it in a
// paragraph of its own, which comes off again.
const BLOCK_CONTAINERS = new Set(["div", "blockquote", "section", "article", "aside", "header", "footer", "nav", "main"])

export function tokenize(html) {
  return Array.from(String(html ?? "").matchAll(TOKEN), ([text]) => {
    if (text.startsWith("<!--")) return { type: /<\/?r:[^>]*>/.test(text) ? "radius" : "comment", text }
    if (/^<\/?r:/.test(text)) return { type: "radius", text }
    const tag = text.match(/^<(\/?)([a-zA-Z][^\s\/>]*)/)
    if (tag) return { type: "tag", text, name: tag[2].toLowerCase(), closing: tag[1] === "/", selfClosing: text.endsWith("/>") }
    return { type: "text", text }
  })
}

const unescapeHtml = (text) =>
  text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")

// Every named character, such as &ndash;, where there's a browser to ask.
function decode(text) {
  if (!text.includes("&") || typeof document === "undefined") return unescapeHtml(text)
  const box = document.createElement("textarea")
  box.innerHTML = text
  return box.value
}

// Each token, with the elements it sits inside.
function walk(tokens, visit) {
  const stack = []
  tokens.forEach((token, index) => {
    visit(token, index, stack)
    if (token.type !== "tag" || WRAPPERS.has(token.name)) return
    const name = SAME[token.name] || token.name
    if (token.closing) {
      const at = stack.lastIndexOf(name)
      if (at >= 0) stack.length = at
    } else if (!token.selfClosing && !VOID.has(name)) {
      stack.push(name)
    }
  })
}

// What's beside a Radius tag: a space, text ("~"), or nothing. Space
// between a tag and an element doesn't count, as CKEditor drops it.
function side(tokens, index, step, between) {
  const next = tokens[index + step]
  if (!next || next.type !== "text") return ""
  const beyond = tokens[index + 2 * step]
  // Nor does any beside the tags of a frame, which stand between blocks.
  if (between && !next.text.trim() && beyond?.type === "radius" && (frameOf(tokens[index].text) || frameOf(beyond.text))) return ""
  const text = next.text.replace(/&nbsp;|&#160;|\u00a0/g, " ")
  if (!text.trim()) return tokens[index + 2 * step]?.type === "radius" ? " " : ""
  return /\s/.test(step < 0 ? text.at(-1) : text[0]) ? " " : "~"
}

const standsAlone = (stack) => !stack.length || BLOCK_CONTAINERS.has(stack.at(-1))

// Formatting a tag can sit in. CKEditor writes it in its own order and
// names (bold in a style becomes <strong>), and visitors see the same.
const FORMATTING = new Set(["a", "span", "strong", "b", "em", "i", "u", "s", "strike", "del", "ins", "code", "small", "big", "sub", "sup",
  "font", "label", "abbr", "cite", "mark", "q", "kbd", "samp", "var", "dfn", "time"])
const place = (stack) => stack.filter((name) => !FORMATTING.has(name)).join(">")

// What has to come back as it went in, in order, and which token it's in:
// - each Radius tag, with what's beside it and the elements it sits inside
// - the words, all those up to the next of the others in one
// - pictures and the like, and links, by address.
const KEPT = /^(img|iframe|video|audio|source|object|embed|form|input|select|textarea|button|script)$/
function contents(tokens) {
  const found = []
  let words = null, link = null
  const add = (one) => {
    if (words) found.push(words)
    words = null
    found.push(one)
  }
  walk(tokens, (token, index, stack) => {
    if (token.type === "radius") {
      add({ index, radius: true, what: `${side(tokens, index, -1, standsAlone(stack))}${token.text}${side(tokens, index, 1, standsAlone(stack))} in ${place(stack)}` })
    } else if (token.type === "text") {
      const text = decode(token.text).replace(/[\s\u00a0\u200b\ufeff]+/g, "")
      if (!text) return
      words ??= { index, what: "", starts: [] }
      words.starts.push([words.what.length, index])
      words.what += text
    } else if (token.type === "tag" && !token.closing) {
      for (const tag of token.text.match(RADIUS_TAG) || []) {
        add({ index, radius: true, what: `${tag} in ${place([...stack, token.name])} attribute` })
      }
      const address = decode(token.text.match(/\s(?:src|href|action|data)\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/i)?.[1] || "").replace(/^["']|["']$/g, "")
      if (KEPT.test(token.name)) add({ index, what: `<${token.name} ${address}>` })
      // A link round bold and plain words can come back as one link or two.
      if (token.name === "a" && address && address !== link && holdsSomething(tokens, index)) add({ index, what: `<a ${link = address}>` })
    }
  })
  if (words) found.push(words)
  return found
}

// CKEditor drops a link with nothing in it, which visitors can't see.
function holdsSomething(tokens, index) {
  for (let i = index + 1; i < tokens.length; i++) {
    const { type, text, name, closing } = tokens[i]
    if (type === "tag" && name === "a" && closing) return false
    if (type === "radius" || (type === "text" && decode(text).trim()) || (type === "tag" && KEPT.test(name))) return true
  }
  return false
}

export const radiusLayout = (html) => contents(tokenize(html)).filter(({ radius }) => radius).map(({ what }) => what)

// The token in was that the editor would first move, change, drop or add
// something at, or null when everything comes back as it went in.
function firstChange(was, now) {
  for (let i = 0; i < Math.max(was.length, now.length); i++) {
    if (was[i]?.what === now[i]?.what) continue
    const one = was[Math.min(i, was.length - 1)]
    if (!one?.starts || !now[i]?.starts) return one?.index ?? 0
    // Words: where the first that differ are.
    let same = 0
    while (one.what[same] !== undefined && one.what[same] === now[i].what[same]) same++
    return one.starts.findLast(([start]) => start <= Math.min(same, one.what.length - 1))[1]
  }
  return null
}

export const changes = (before, after) => firstChange(contents(tokenize(before)), contents(tokenize(after))) !== null

const encode = (text) => encodeURIComponent(text).replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

// The tags in an attribute's value, such as a link's address, as tokens the
// editor leaves alone, and as they're written. The value is in double quotes.
export const attributeTokens = (value) =>
  value.replace(RADIUS_TAG, (tag) => `{radius:${encode(tag.includes("'") ? tag : tag.replace(/"/g, "'"))}}`)
export const writtenTags = (value) => value.replace(/\{radius:([A-Za-z0-9%._-]*)\}/g, (_token, tag) => decodeURIComponent(tag))

const label = (tag, alone) => `<radius-tag data-tag="${encode(tag)}"${alone ? ' data-alone="1"' : ""}></radius-tag>`
const frame = (tag) => `<radius-frame data-tag="${encode(tag)}"><radius-within>`
const FRAME_END = "</radius-within></radius-frame>"
const box = (html) => `<radius-box data-html="${encode(html)}"></radius-box>`

// Going into the editor: each Radius tag becomes a label, one in an
// attribute (href="<r:url />") a {radius:...} token, and each of boxes, given
// as [from, to] in the tokens, a box. Each of lines, given the same way, is
// several tags in one label, and each of frames a frame. A label is "alone"
// where its tag stands between blocks.
export function markRadiusTags(html, boxes = [], lines = [], frames = []) {
  const tokens = tokenize(html)
  let marked = ""
  walk(tokens, (token, index, stack) => {
    const holding = (parts) => parts.find(([from, to]) => from <= index && index < to)
    const inside = holding(boxes), line = !inside && holding(lines)
    const alone = standsAlone(stack)
    if (inside) {
      if (inside[0] === index) marked += box(textOf(tokens, inside))
    } else if (line) {
      if (line[0] === index) marked += label(textOf(tokens, line), alone)
    } else if (frames.some(([from]) => from === index)) {
      marked += frame(token.text)
    } else if (frames.some(([, to]) => to === index + 1)) {
      marked += FRAME_END
    } else if (token.type === "radius") {
      marked += label(token.text, alone)
    } else if (token.type === "tag") {
      marked += token.text.replace(RADIUS_TAG, (tag) => `{radius:${encode(tag)}}`)
    } else {
      marked += token.text
    }
  })
  return marked
}

const textOf = (tokens, [from, to]) => tokens.slice(from, to).map(({ text }) => text).join("")

// Radius tags someone pasted or typed as words, as labels.
export const labelWrittenTags = (html) =>
  html.replace(/&lt;(\/?r:(?:(?!&gt;|<).)*)&gt;/g, (_all, inside) => label(`<${unescapeHtml(inside)}>`))

const ALONE = `<radius-tag (?=[^>]*data-alone)[^>]*></radius-tag>`
const ALONE_PARAGRAPH = new RegExp(`<p>((?:\\s|&nbsp;)*${ALONE}(?:\\s|&nbsp;|${ALONE})*)</p>`, "g")

// Coming out: the labels and boxes back to what they were, without the
// paragraph CKEditor put round a tag standing between blocks, and without
// the ids CKEditor gives list items.
export function restoreRadiusTags(html) {
  const open = []
  return String(html ?? "")
    .replace(/<radius-frame[^>]* data-tag="([^"]*)"[^>]*>\s*<radius-within[^>]*>|<\/radius-within>\s*<\/radius-frame>/g, (_element, tag) => {
      if (tag === undefined) return `\n${open.pop()}`
      const written = decodeURIComponent(tag)
      open.push(`</${pairOf(written).name}>`)
      return `${written}\n`
    })
    .replace(/ data-list-item-id="[^"]*"/g, "")
    .replace(ALONE_PARAGRAPH, (_paragraph, inside) => inside.replace(/&nbsp;/g, " "))
    .replace(/\{radius:([A-Za-z0-9%._-]*)\}/g, (_token, tag) => decodeURIComponent(tag))
    .replace(/<radius-(?:tag|box)[^>]* data-(?:tag|html)="([^"]*)"[^>]*><\/radius-(?:tag|box)>/g, (_element, text) => decodeURIComponent(text))
}

// The parts a box can take the place of: each element, and each Radius tag
// with what it holds. The smallest first.
const NOT_BOXED = new Set(["li", "td", "th", "tr", "tbody", "thead", "tfoot", "caption", "colgroup", "dt", "dd", "figcaption"])
function parts(tokens) {
  const found = [], open = []
  const close = (name, to) => {
    const at = open.findLastIndex((one) => one.name === name)
    if (at < 0) return
    if (!FORMATTING.has(name) && !NOT_BOXED.has(name)) found.push([open[at].from, to])
    open.length = at
  }
  tokens.forEach((token, index) => {
    if (token.type === "tag") {
      if (token.closing) close(token.name, index + 1)
      else if (!token.selfClosing && !VOID.has(token.name)) open.push({ name: token.name, from: index })
    } else if (token.type === "radius") {
      const [tag, closing, name] = token.text.match(/<(\/?)(r:[^\s>\/]*)[^>]*>/)
      if (closing) close(name, index + 1)
      else if (tag.endsWith("/>")) found.push([index, index + 1])
      else open.push({ name, from: index })
    }
  })
  return found.sort((a, b) => (a[1] - a[0]) - (b[1] - b[0]))
}

// A tag that sends the tags inside it to another page. The if_ and unless_
// ones only show or hide what they hold.
const RADIUS_PAIR = /^<(\/?)(r:[^\s>\/]+)[^>]*?(\/?)>$/
export const pairOf = (tag) => {
  const [, closing, name, single] = tag.match(RADIUS_PAIR) || []
  return name && !single ? { name, closing: Boolean(closing), away: !/^r:(?:if|unless)_/.test(name) } : null
}

// What a frame's opening tag says: whether it's for the people the tag names
// or for everybody else, and the groups it names, as they're written. Nothing
// for any other tag.
const FRAME = /^<\/?r:(if|unless)_member(?: group="([^"<>]*)")?\s*>$/
export function frameOf(tag) {
  const [, kind, groups = ""] = tag.match(FRAME) || []
  return kind ? { others: kind === "unless", groups } : null
}
export const frameTag = ({ others, groups }) => `<r:${others ? "unless" : "if"}_member${groups ? ` group="${groups}"` : ""}>`

// The pairs that are frames: those standing between blocks, or filling a
// table's cell, with nothing but whole blocks inside.
const BLOCKS = new Set(["address", "article", "aside", "blockquote", "div", "dl", "fieldset", "figure", "footer", "form", "h1", "h2", "h3", "h4",
  "h5", "h6", "header", "hr", "main", "nav", "ol", "p", "pre", "section", "table", "ul"])
function frameParts(tokens) {
  const framing = []
  walk(tokens, ({ type, text }, index, stack) => {
    framing[index] = type === "radius" && frameOf(text) && (standsAlone(stack) || /^t[dh]$/.test(stack.at(-1)))
  })
  return parts(tokens).filter(([from, to]) => {
    if (!framing[from] || !framing[to - 1] || to - from < 3) return false
    const inside = tokens.slice(from + 1, to - 1), open = []
    let holds = false
    for (const { type, text, name, closing, selfClosing } of inside) {
      if (type === "text" && !open.length && text.trim()) return false
      if (type === "radius" && !open.length) holds = true
      if (type !== "tag") continue
      if (closing) {
        if (open.pop() !== name) return false
      } else {
        if (!open.length && !BLOCKS.has(name)) return false
        holds = true
        if (!selfClosing && !VOID.has(name)) open.push(name)
      }
    }
    return holds && !open.length
  })
}

// The parts that are a form's work (forms.js), as boxes and lines. recognise
// is given a part's code, whether it's inside a tag that goes to another
// page, and whether it stands between blocks, and says "box", "line" or
// nothing. The biggest is taken first.
function formParts(tokens, recognise) {
  const boxes = [], lines = [], away = [], alone = []
  const open = []
  walk(tokens, (_token, index, stack) => { alone[index] = standsAlone(stack) })
  tokens.forEach((token, index) => {
    away[index] = open.some((one) => one.away)
    const pair = token.type === "radius" && pairOf(token.text)
    if (!pair) return
    if (!pair.closing) open.push(pair)
    else {
      const at = open.findLastIndex(({ name }) => name === pair.name)
      if (at >= 0) open.length = at
    }
  })
  for (const part of parts(tokens).reverse()) {
    const [from, to] = part
    if (to - from < 2 || [...boxes, ...lines].some(([start, end]) => from < end && start < to)) continue
    const kind = recognise(textOf(tokens, part), away[from], alone[from])
    if (kind) (kind === "box" ? boxes : lines).push(part)
  }
  return { boxes, lines }
}

// The text marked for the editor, with a box round each part it would
// change. roundTrip is what the editor makes of a marked text. A text it
// can't take any other way is one box. recognise is for the forms (formParts),
// and framed says whether to make frames.
export function markForEditor(html, roundTrip, recognise = () => null, framed = false) {
  if (!/[<&]/.test(html)) return html
  const tokens = tokenize(html), was = contents(tokens), choices = parts(tokens)
  const forms = formParts(tokens, recognise)
  const frames = framed ? frameParts(tokens) : []
  const mark = (boxes) => markRadiusTags(html, boxes, forms.lines, frames)
  const changed = (boxes) => firstChange(was, contents(tokenize(restoreRadiusTags(roundTrip(mark(boxes))))))
  let boxes = forms.boxes
  for (let tries = 0; tries < 200; tries++) {
    const index = changed(boxes)
    if (index === null) return mark(needed(boxes, changed, forms.boxes))
    const size = ([from, to] = [0, 0]) => to - from
    const now = boxes.find(([from, to]) => from <= index && index < to)
    const next = choices.find((part) => part[0] <= index && index < part[1] && size(part) > size(now))
    if (!next) break
    boxes = [...boxes.filter(([from, to]) => from < next[0] || to > next[1]), next]
  }
  return boxed(html)
}

// A change can show first in what's beside the part at fault, so each box
// but the last comes off again if the text does without it.
function needed(boxes, changed, kept) {
  for (const one of boxes.length > 1 ? boxes : []) {
    if (kept.includes(one)) continue
    const others = boxes.filter((other) => other !== one)
    if (changed(others) === null) boxes = others
  }
  return boxes
}

export const boxed = box
