// The rules of the "Add from the site" forms (forms.js), with Node's own test
// runner: node --test test/javascript.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync(new URL("../../app/javascript/radiant_ck_editor_filter/forms.js", import.meta.url), "utf8")
const { FORMS, ORDERS, DETAIL_NAMES, known, plain } = await import(`data:text/javascript,${encodeURIComponent(source)}`)

const WORDS = { previous: "Previous:", next: "Next:" }
const made = (name, values = {}) => FORMS[name].write({ ...FORMS[name].start, ...values }, WORDS)

test("each form knows its own code again, however it's spaced", () => {
  const each = []
  for (const from of ["here", "one", "many", "two", "related"]) for (const order of ORDERS) for (const number of [0, 5]) {
    for (const more of [{ show: [] }, { show: ["date", "words", "picture"] }, { as: "snippet", snippet: "news item" }, { paged: number > 0 }]) {
      each.push(["list", { from, order, number: from === "related" ? 0 : number, page: 14, pages: [14, 33], ...more }])
    }
  }
  DETAIL_NAMES.forEach((what) => each.push(["detail", { what }]))
  ORDERS.slice(1).forEach((order) => each.push(["around", { order }]))
  each.push(["text", { page: 3 }], ["text", { page: 3, part: "see-also" }], ["snippet", { snippet: "top" }])
  for (const [name, values] of each) {
    const code = made(name, values)
    for (const spaced of [code, code.replace(/ \/>/g, "/>").replace(/\s+/g, " ")]) {
      const found = known(spaced, WORDS)
      assert.equal(found?.name, name, spaced)
      assert.equal(made(name, found.values), code)
    }
  }
})

test("code a form would write differently isn't its own", () => {
  for (const code of ['<r:children:each limit="5"><r:link /></r:children:each>', '<ul class="menu"><r:children:each><li><r:link /></li></r:children:each></ul>',
    '<ul><r:children:each by="slug" order="asc"><li><r:link /></li></r:children:each></ul>', '<r:find id="3"><r:content part="body" /></r:find>',
    '<r:find url="/news/"><r:content /></r:find>', '<r:snippet name="top">x</r:snippet>', "<r:slug />", '<r:find id="3">', "<p>Words</p>", ""]) {
    assert.equal(known(code, WORDS), null, code)
  }
})

test("what's about this page isn't known inside a tag that goes to another", () => {
  assert.equal(known("<r:title />", WORDS, true), null)
  assert.equal(known(made("list"), WORDS, true), null)
  assert.equal(known(made("list", { from: "one", page: 3 }), WORDS, true).name, "list")
  assert.equal(known('<r:snippet name="top" />', WORDS, true).name, "snippet")
})

test("several pages are combined, and related pages are sorted on their own tag", () => {
  assert.equal(plain(made("list", { from: "many", pages: [14, 33], show: [] })),
    '<r:aggregate ids="14; 33"><ul><r:children:each limit="5" by="published_at" order="desc"><li><r:link/></li></r:children:each></ul></r:aggregate>')
  assert.equal(plain(made("list", { from: "related", order: "title asc", show: [] })),
    '<r:related_pages order="title asc"><ul><r:each><li><r:link/></li></r:each></ul></r:related_pages>')
})

test("with the newest first, the previous page is a newer one", () => {
  assert.match(made("around", { order: "published_at desc" }), /^<p><r:next by="published_at">Previous: /)
  assert.match(made("around", { order: "title asc" }), /^<p><r:previous by="title">Previous: /)
})

test("a date keeps its format", () => {
  const code = '<r:date format="%Y" />'
  assert.equal(made("detail", known(code, WORDS).values), code)
  assert.equal(made("detail", known("<r:date/>", WORDS).values), "<r:date />")
})
