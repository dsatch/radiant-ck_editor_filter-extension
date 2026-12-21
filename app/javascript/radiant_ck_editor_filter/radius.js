// Radius tags in CKEditor 5 (Dean, 21 December 2026). CKEditor 4 hid them
// and kept them where they were (protectedSource). CKEditor 5 rebuilds the
// text as its own document, which has no place for them: hidden as
// comments, spaces beside them went, a tag on its own was lost, and loop
// tags around list items moved. So here they're shown as markers in the
// text (<code class="radius-tag">), which keep their place and spacing,
// and the editor checks that every tag would come back as it went in
// (changedRadiusTag); where one wouldn't, as with a loop around list items
// or table cells, the text stays as HTML in the text box.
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
    if (text.startsWith("<!--")) return { type: "comment", text }
    if (/^<\/?r:/.test(text)) return { type: "radius", text }
    const tag = text.match(/^<(\/?)([a-zA-Z][^\s\/>]*)/)
    if (tag) return { type: "tag", text, name: tag[2].toLowerCase(), closing: tag[1] === "/", selfClosing: text.endsWith("/>") }
    return { type: "text", text }
  })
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
function side(tokens, index, step) {
  const next = tokens[index + step]
  if (!next || next.type !== "text") return ""
  const text = next.text.replace(/&nbsp;|&#160;|\u00a0/g, " ")
  if (!text.trim()) return tokens[index + 2 * step]?.type === "radius" ? " " : ""
  return /\s/.test(step < 0 ? text.at(-1) : text[0]) ? " " : "~"
}

// Each Radius tag, as written, with what's beside it and the elements it
// sits inside.
export function radiusLayout(html) {
  const tokens = tokenize(html)
  const layout = []
  walk(tokens, (token, index, stack) => {
    if (token.type === "radius") {
      layout.push(`${side(tokens, index, -1)}${token.text}${side(tokens, index, 1)} in ${stack.join(">")}`)
    } else if (token.type === "tag") {
      for (const tag of token.text.match(RADIUS_TAG) || []) {
        layout.push(`${tag} in ${[...stack, SAME[token.name] || token.name].join(">")} attribute`)
      }
    }
  })
  return layout
}

// The first Radius tag the editor would move, change, drop or add, or null
// when every one comes back as it went in.
export function changedRadiusTag(before, after) {
  const was = radiusLayout(before)
  const now = radiusLayout(after)
  for (let i = 0; i < Math.max(was.length, now.length); i++) {
    if (was[i] !== now[i]) return (was[i] ?? now[i]).match(RADIUS_TAG)[0]
  }
  return null
}

const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const unescapeHtml = (text) =>
  text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
const encodeTag = (tag) => encodeURIComponent(tag).replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

// Going into the editor: each Radius tag becomes a marker, and one in an
// attribute (href="<r:url />") a {radius:...} token.
export function markRadiusTags(html) {
  const tokens = tokenize(html)
  let marked = ""
  walk(tokens, (token, _index, stack) => {
    if (token.type === "radius") {
      const block = !stack.length || BLOCK_CONTAINERS.has(stack.at(-1))
      marked += `<code class="${block ? "radius-tag radius-block" : "radius-tag"}">${escapeHtml(token.text)}</code>`
    } else if (token.type === "tag") {
      marked += token.text.replace(RADIUS_TAG, (tag) => `{radius:${encodeTag(tag)}}`)
    } else {
      marked += token.text
    }
  })
  return marked
}

const CLASSES = `(?:radius-tag radius-block|radius-block radius-tag)`
const BLOCK_MARKER = `<code class="${CLASSES}">[^<]*</code>`
const BLOCK_PARAGRAPH = new RegExp(`<p>((?:\\s|&nbsp;)*${BLOCK_MARKER}(?:\\s|&nbsp;|${BLOCK_MARKER})*)</p>`, "g")
const MARKER = new RegExp(`<code class="(?:radius-tag|${CLASSES})">([^<]*)</code>`, "g")

// Coming out: the markers back to Radius tags, without the paragraph
// CKEditor put around one standing between blocks, and without the ids
// CKEditor gives list items.
export function restoreRadiusTags(html) {
  return String(html ?? "")
    .replace(BLOCK_PARAGRAPH, (_paragraph, inside) => inside.replace(/&nbsp;/g, " "))
    .replace(MARKER, (_marker, text) => unescapeHtml(text))
    .replace(/\{radius:([A-Za-z0-9%._-]*)\}/g, (_token, tag) => decodeURIComponent(tag))
    .replace(/ data-list-item-id="[^"]*"/g, "")
}
