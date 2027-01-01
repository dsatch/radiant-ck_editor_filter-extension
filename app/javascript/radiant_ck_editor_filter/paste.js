// What's pasted, tidied: the lines of a PDF joined into paragraphs, and the
// formatting of Word, Google Docs or a web page brought down to what a
// page's own stylesheet dresses.

// Lines a page's width broke. Shorter ones could be a list or an address,
// and longer ones are paragraphs already.
const NARROWEST = 30, WIDEST = 170
const MARKER = /^\s*(?:[•‣▪●◦■□–—*·\uf0b7-]\s|\(?(?:\d{1,3}|[a-z]|[ivx]{1,4})[.)]\s|\d+(?:\.\d+)+\s+[a-z])/i
const UNFINISHED = /(?:,|\b(?:a|an|and|are|as|at|be|by|for|from|in|is|it|of|on|or|that|the|this|to|was|were|which|with))$/i
// Words often joined to another by a hyphen, which stays at a line's end.
const COMPOUND = /(?:^|[^\p{L}])(?:cross|far|first|five|four|full|half|hard|high|large|long|low|mid|non|one|second|self|semi|short|single|six|slow|small|soft|fast|ten|third|three|two|under|well|year)-$/iu

// How each line goes on to the next: with a space, " "; with nothing, "";
// with its hyphen taken off, "-"; or null, where a paragraph ends. Null
// alone if the lines aren't ones a page's width broke: a poem, a list, a
// table or an address stays as it is.
//
// A line was broken if the next line's first word wouldn't have fitted.
export function lineJoins(lines) {
  const texts = lines.map((line) => line.replace(/\s+/g, " ").trim())
  let broken = 0, midSentence = 0
  const joins = texts.slice(0, -1).map((text, at) => {
    const next = texts[at + 1]
    if (!text || !next || MARKER.test(next)) return null
    const width = Math.max(...near(texts, at).map((one) => one.length))
    if (width < NARROWEST || width > WIDEST) return null
    const goesOn = /^[\p{Ll}(]/u.test(next) || UNFINISHED.test(text)
    const split = /[\p{L}\d][-\u00ad\u2010]$/u.test(text)
    const full = split || text.length + 1 + next.split(" ")[0].length >= width * 0.9
    if (!full && !(goesOn && text.length >= width * 0.7 && !/[.!?:]$/.test(text))) return null
    broken += 1
    if (goesOn || split) midSentence += 1
    return hyphen(text, next)
  })
  return broken && midSentence >= broken * 0.4 ? joins : null
}

// The lines round this one, as a PDF's columns and boxes differ in width.
function near(texts, at) {
  let from = at, to = at + 1
  while (from > 0 && at - from < 4 && texts[from - 1]) from -= 1
  while (to < texts.length - 1 && to - at < 4 && texts[to + 1]) to += 1
  return texts.slice(from, to + 1)
}

function hyphen(text, next) {
  if (/\u00ad$/.test(text)) return "-"
  if (!/[\p{L}\d][-\u2010]$/u.test(text)) return /[\p{L}\d][–—/]$/u.test(text) ? "" : " "
  return /^\p{Ll}/u.test(next) && /\p{Ll}[-\u2010]$/u.test(text) && !COMPOUND.test(text) ? "-" : ""
}

// The letters a PDF joins, such as "fi" in one character.
export const separateLetters = (text) => text.replace(/[\ufb00-\ufb06]/g, (letters) => letters.normalize("NFKC"))

// Words with a PDF's lines joined, a blank line between paragraphs, as
// they'd be if they were typed.
export function joinLines(text) {
  const lines = separateLetters(text).replace(/\r\n?/g, "\n").replace(/\f/g, "\n").replace(/^\n+|\s+$/g, "").split("\n")
  const joins = lineJoins(lines)
  if (!joins) return separateLetters(text)
  return lines.reduce((joined, line, at) => {
    const join = joins[at - 1]
    if (join === null) return `${joined.trimEnd()}\n\n${line.trim()}`
    return (join === "-" ? joined.trimEnd().slice(0, -1) : joined.trimEnd()) + (join === " " ? " " : "") + line.trim()
  }).replace(/\n{3,}/g, "\n\n")
}

const LEFT_OUT = "script, style, meta, link, title, img, picture, svg, video, audio, iframe, object, button, input, select, textarea"
const AS = { B: "strong", STRONG: "strong", I: "em", EM: "em", S: "s", STRIKE: "s", DEL: "s", SUB: "sub", SUP: "sup" }
const BLOCKS = new Set("P H1 H2 H3 H4 H5 H6 UL OL LI TABLE THEAD TBODY TFOOT TR TD TH CAPTION BLOCKQUOTE PRE HR".split(" "))
const HOLDERS = new Set("DIV SECTION ARTICLE MAIN HEADER FOOTER ASIDE NAV FIGURE FIGCAPTION ADDRESS DL DT DD CENTER FORM FIELDSET DETAILS SUMMARY".split(" "))
const KEPT = { A: ["href"], OL: ["start"], TD: ["colspan", "rowspan"], TH: ["colspan", "rowspan", "scope"] }
const ALL = [...BLOCKS, ...HOLDERS].join(",")

// A link's address without the site's own part, if it's to one of these hosts:
// a browser adds that to what's copied, and it's wrong once the site moves.
export function withoutHost(href, hosts) {
  const bare = (host) => host.toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "")
  const [, host, rest] = href.trim().match(/^https?:\/\/([^/?#]+)(.*)$/is) || []
  if (!host || !hosts.some((own) => own && bare(own) === bare(host))) return href
  return rest.startsWith("/") ? rest : `/${rest}`
}

// Pasted HTML with its headings, bold, italics, lists, links and tables, and
// without its fonts, colours, sizes and pictures. hosts: the site's own.
export function tidyPasted(html, hosts = []) {
  const source = new DOMParser().parseFromString(html, "text/html")
  source.querySelectorAll("a[href]").forEach((link) => link.setAttribute("href", withoutHost(link.getAttribute("href"), hosts)))
  source.querySelectorAll(LEFT_OUT).forEach((element) => element.remove())
  // A page's title is its first heading, so those in the text start at the second.
  const lower = source.querySelector("h1") ? 1 : 0
  const body = document.implementation.createHTMLDocument("").body
  blocks(source.body, body, lower)
  joinParagraphs(body)
  return body.innerHTML
}

// The blocks in an element, with the words between them as paragraphs.
function blocks(from, to, lower) {
  let paragraph = null
  const end = () => {
    if (paragraph && !tidyWords(paragraph)) paragraph.remove()
    paragraph = null
  }
  const own = ["LI", "TD", "TH", "CAPTION"].includes(to.nodeName)
  for (const node of from.childNodes) {
    const block = node.nodeType === 1 && (BLOCKS.has(node.nodeName) || HOLDERS.has(node.nodeName) || node.querySelector(ALL))
    if (!block) {
      if (!paragraph && node.nodeType !== 1 && !node.data?.trim()) continue
      if (!paragraph) paragraph = add(to, own && !to.childNodes.length ? "span" : "p")
      inline(node, paragraph)
      continue
    }
    end()
    if (!BLOCKS.has(node.nodeName)) blocks(node, to, lower)
    else if (/^(P|H\d)$/.test(node.nodeName) && !node.querySelector(ALL)) {
      const made = add(to, node.nodeName === "P" ? "p" : `h${Math.min(6, Number(node.nodeName[1]) + lower)}`)
      inlines(node, made)
      if (made.nodeName !== "P") made.querySelectorAll("strong").forEach((bold) => bold.replaceWith(...bold.childNodes))
      if (!tidyWords(made)) made.remove()
    } else if (node.nodeName === "HR") add(to, "hr")
    else if (node.nodeName === "PRE") add(to, "pre").textContent = node.textContent
    else blocks(node, keep(node, add(to, node.nodeName.toLowerCase())), lower)
  }
  end()
  to.querySelectorAll(":scope > span").forEach((span) => span.replaceWith(...span.childNodes))
}

const add = (to, name) => to.appendChild(to.ownerDocument.createElement(name))

function keep(from, to) {
  for (const name of KEPT[from.nodeName] || []) {
    const value = from.getAttribute(name)
    if (value && value !== "1") to.setAttribute(name, value)
  }
  return to
}

const inlines = (from, to) => from.childNodes.forEach((node) => inline(node, to))

function inline(node, to) {
  if (node.nodeType === 3) return void to.append(separateLetters(node.data).replace(/\s+/g, " "))
  if (node.nodeType !== 1) return
  if (node.nodeName === "BR") return void add(to, "br")
  if (node.nodeName === "A" && /^(https?:|mailto:|tel:|\/(?!\/))/i.test(node.getAttribute("href")?.trim() || "")) to = keep(node, add(to, "a"))
  for (const name of dressing(node)) if (!to.closest(name)) to = add(to, name)
  inlines(node, to)
}

// Google Docs, and some of Word, says it's bold with a style.
function dressing(node) {
  const { fontWeight, fontStyle, textDecoration, textDecorationLine, verticalAlign } = node.style
  const names = new Set()
  if (AS[node.nodeName] && !(AS[node.nodeName] === "strong" && /^(normal|[1-4]00)$/.test(fontWeight))) names.add(AS[node.nodeName])
  if (/^(bold|bolder|[6-9]00)$/.test(fontWeight)) names.add("strong")
  if (/^(italic|oblique)/.test(fontStyle)) names.add("em")
  if (/line-through/.test(textDecoration + textDecorationLine)) names.add("s")
  if (verticalAlign === "super") names.add("sup")
  if (verticalAlign === "sub") names.add("sub")
  return names
}

// Whether there are words here, once the space round them is gone.
function tidyWords(element) {
  for (const [side, spaces] of [["firstChild", /^\s+/], ["lastChild", /\s+$/]]) {
    let node
    while ((node = element[side])) {
      while (node[side]) node = node[side]
      if (node.nodeType === 3) node.data = node.data.replace(spaces, "")
      if (node.nodeType === 3 && node.data) break
      while (node !== element && !node.childNodes.length && !node.data) {
        const { parentNode } = node
        node.remove()
        node = parentNode
      }
      if (node === element && !element.childNodes.length) break
    }
  }
  return !!element.textContent
}

// A PDF's lines can come as paragraphs, or with line breaks.
function joinParagraphs(body) {
  let run = []
  for (const element of [...body.children, null]) {
    if (element?.nodeName === "P") { run.push(element); continue }
    if (run.length) joinRun(run)
    run = []
  }
}

function joinRun(run) {
  const lines = run.flatMap(splitAtBreaks)
  const joins = lineJoins(lines.map((line) => line.textContent))
  if (!joins) return
  const first = run[0], place = document.createComment("")
  first.before(place)
  let current = null
  lines.forEach((line, at) => {
    const join = at ? joins[at - 1] : null
    if (join === null || !current) {
      if (!tidyWords(line)) return void (current = null)
      place.before(current = line)
      return
    }
    tidyWords(current)
    tidyWords(line)
    if (join === "-") lastText(current).data = lastText(current).data.slice(0, -1)
    if (join === " ") lastText(current).data += " "
    current.append(...line.childNodes)
    current.normalize()
  })
  run.forEach((paragraph) => { if (!lines.includes(paragraph)) paragraph.remove() })
  place.remove()
}

function lastText(element) {
  let node = element
  while (node.lastChild) node = node.lastChild
  return node
}

// A paragraph's lines, each a paragraph with the bold and links it was in.
function splitAtBreaks(paragraph) {
  const lines = [], { ownerDocument } = paragraph, range = ownerDocument.createRange()
  range.setStart(paragraph, 0)
  for (const br of [...paragraph.querySelectorAll("br"), null]) {
    if (br) range.setEndBefore(br)
    else range.setEnd(paragraph, paragraph.childNodes.length)
    const line = ownerDocument.createElement("p")
    line.append(range.cloneContents())
    lines.push(line)
    if (br) range.setStartAfter(br)
  }
  return lines
}
