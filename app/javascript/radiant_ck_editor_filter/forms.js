// The forms for people who don't know Radius: each writes ordinary Radius
// tags from a few choices, and knows its own again when it meets them, so
// nothing extra is saved with the text.
//
// A form takes code as its own only if it would write the same code itself,
// apart from spacing (known). Anything else stays as code, so opening a form
// and saving can't lose something it doesn't show.
//
// Each form has:
//   block  - it's a box in the editor (radius.js), rather than a label
//   here   - whether it's about the page it's on, so inside a tag that goes
//            to another page, such as r:find, it isn't what it says
//   needs  - the tag a site must have for it
//   start  - the choices to begin with
//   write  - the choices as code, and read, code as choices or nothing
//
// No imports, so it can be tested without a browser.

// Code without the spacing that makes no difference to it.
export const plain = (code) => code.replace(/\s+/g, " ").replace(/ ?\/>/g, "/>").replace(/> </g, "><")
  .replace(/='([^'"]*)'/g, '="$1"').trim()

const DATE = '<r:date format="%-d %B %Y" />'
const WORDS = '<r:truncated words="25"><r:content /></r:truncated>'
const PICTURE = '<r:assets:first><r:asset:image size="thumbnail" /></r:assets:first>'

// The order a list is in: a field and a direction, or "" for the site's own.
export const ORDERS = ["", "published_at desc", "published_at asc", "title asc", "position asc"]
const SORT = / by="([a-z_]+)" order="(asc|desc)"/

const LOOPS = { here: "children:each", one: "children:each", many: "children:each", two: "grandchildren:each", related: "each" }

const list = {
  block: true,
  here: ({ from }) => from === "here" || from === "related",
  start: { from: "here", page: null, pages: [], number: 5, paged: false, order: "published_at desc", as: "list", show: ["date"], snippet: "" },
  missing: ({ from, page, pages, as, snippet }) =>
    ((from === "one" || from === "two") && !page && "page") || (from === "many" && !pages.length && "pages") ||
    (as === "snippet" && !snippet && "snippet"),
  write({ from, page, pages, number, paged, order, as, show, snippet }) {
    const related = from === "related"
    const [by, direction] = order.split(" ")
    const how = related ? "" : (number > 0 ? (paged ? ` paginated="true" per_page="${number}"` : ` limit="${number}"`) : "") +
      (by ? ` by="${by}" order="${direction}"` : "")
    const each = as === "snippet" ? `<r:snippet name="${snippet}" />` :
      `  <li><r:link />${show.includes("date") ? ` ${DATE}` : ""}${show.includes("picture") ? `\n    ${PICTURE}` : ""}${show.includes("words") ? `\n    ${WORDS}` : ""}</li>`
    const loop = `<r:${LOOPS[from]}${how}>\n${each}\n</r:${LOOPS[from]}>`
    const all = as === "snippet" ? loop : `<ul>\n${loop}\n</ul>`
    if (related) return `<r:related_pages${by ? ` order="${order}"` : ""}>\n${all}\n</r:related_pages>`
    if (from === "many") return `<r:aggregate ids="${pages.join("; ")}">\n${all}\n</r:aggregate>`
    return from === "here" ? all : `<r:find id="${page}">\n${all}\n</r:find>`
  },
  read(code) {
    const found = (pattern) => code.match(pattern)?.[1]
    const page = Number(found(/^<r:find id="(\d+)">/)) || null
    const pages = (found(/^<r:aggregate ids="([\d; ]+)">/) || "").split(";").map(Number).filter(Boolean)
    const related = code.startsWith("<r:related_pages")
    const snippet = found(/<r:snippet name="([^"]+)"\/>/)
    const sort = related ? found(/^<r:related_pages order="([a-z_]+ (?:asc|desc))">/) : code.match(SORT)?.slice(1).join(" ")
    if (!/<r:(?:grandchildren:|children:)?each\b/.test(code) || !ORDERS.includes(sort || "")) return null
    return {
      from: related ? "related" : pages.length ? "many" : !page ? "here" : code.includes("<r:grandchildren:each") ? "two" : "one",
      page, pages, order: sort || "",
      number: Number(found(/ (?:limit|per_page)="(\d+)"/)) || 0, paged: code.includes(' paginated="true"'),
      as: snippet ? "snippet" : "list", snippet: snippet || "",
      show: [["date", DATE], ["words", WORDS], ["picture", PICTURE]].filter(([, one]) => code.includes(plain(one))).map(([name]) => name)
    }
  }
}

const text = {
  start: { page: null, part: "body" },
  missing: ({ page }) => !page && "page",
  write: ({ page, part }) => `<r:find id="${page}"><r:content${part && part !== "body" ? ` part="${part}"` : ""} /></r:find>`,
  read(code) {
    const [, page, part = "body"] = code.match(/^<r:find id="(\d+)"><r:content(?: part="([^"]*)")?\/><\/r:find>$/) || []
    return page ? { page: Number(page), part } : null
  }
}

// A date keeps the format it was written with.
const DETAILS = {
  title: () => "<r:title />",
  breadcrumbs: () => "<r:breadcrumbs />",
  date: (format) => `<r:date${format} />`,
  today: (format) => `<r:date for="now"${format} />`,
  author: () => "<r:author />",
  parent: () => "<r:parent:link />"
}
export const DETAIL_NAMES = Object.keys(DETAILS)

const detail = {
  here: () => true,
  start: { what: "title", format: ' format="%-d %B %Y"' },
  write: ({ what, format }) => DETAILS[what](format),
  read(code) {
    const format = code.match(/^<r:date(?: for="now")?( format="[^"]*")?\/>$/)?.[1] || ""
    const what = DETAIL_NAMES.find((name) => plain(DETAILS[name](format)) === code)
    // Changing another detail to a date gives it the usual format.
    return what ? { what, format: code.startsWith("<r:date") ? format : detail.start.format } : null
  }
}

// r:next goes up the order and r:previous down it, whichever way the pages
// are listed, so with the newest first they change places.
const around = {
  block: true,
  here: () => true,
  start: { order: "position asc" },
  write({ order }, { previous, next }) {
    const [by, direction] = order.split(" ")
    const [back, on] = direction === "desc" ? ["next", "previous"] : ["previous", "next"]
    return `<p><r:${back} by="${by}">${previous} <r:link /></r:${back}>\n<r:${on} by="${by}">${next} <r:link /></r:${on}></p>`
  },
  read(code) {
    const [, first, by] = code.match(/^<p><r:(previous|next) by="([a-z_]+)">/) || []
    const order = `${by} ${first === "next" ? "desc" : "asc"}`
    return ORDERS.includes(order) ? { order } : null
  }
}

const snippet = {
  needs: "snippet",
  start: { snippet: "" },
  missing: ({ snippet }) => !snippet && "snippet",
  write: ({ snippet }) => `<r:snippet name="${snippet}" />`,
  read: (code) => {
    const name = code.match(/^<r:snippet name="([^"]+)"\/>$/)?.[1]
    return name ? { snippet: name } : null
  }
}

export const FORMS = { list, text, detail, around, snippet }

const LONGEST = 1500

// The form code belongs to, and the choices it was made with, or nothing.
// words are those that go in the page (previous and next). inside says the
// code is within a tag that goes to another page. more are other extensions'
// forms (extension_forms.js).
export function known(code, words, inside = false, more = {}) {
  if (code.length > LONGEST || !/^\s*<(?:r:|ul>|p>)/.test(code)) return null
  const given = plain(code)
  for (const [name, form] of Object.entries({ ...FORMS, ...more })) {
    const values = form.read(given)
    if (!values || (inside && form.here?.(values)) || form.missing?.(values)) continue
    if (plain(form.write(values, words)) === given) return { name, form, values }
  }
  return null
}

const put = (text, given) => text.replace(/%\{(\w+)\}/g, (_all, name) => given[name])

// What a form's choices show visitors, in words. title gives a page's name.
export function say(name, values, words, title) {
  const { from, order, number, paged, page, pages, part } = values
  const sorted = words.sorted[ORDERS.indexOf(order)]
  if (name === "list") {
    const related = from === "related"
    const limited = !related && number > 0
    const amount = limited && !paged ? put(words.upTo, { number }) : words.all
    const names = pages.map(title)
    const where = put(words.where[from], { page: from === "many" ? put(names.length > 1 ? words.and : "%{last}",
      { first: names.slice(0, -1).join(", "), last: names.at(-1) }) : page && title(page) })
    return [`${amount} ${where}`, sorted, limited && paged && put(words.paged, { number }), values.as === "snippet" && put(words.withSnippet, values)].filter(Boolean).join(", ")
  }
  if (name === "text") return put(part === "body" ? words.mainText : words.partText, { page: title(page), part })
  if (name === "detail") return words.detailShown[values.what]
  if (name === "around") return put(words.eitherSide, { order: sorted })
  return values.snippet
}
