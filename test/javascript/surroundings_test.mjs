// Where the cursor is in the code, for the Source view. What needs the editor
// itself isn't here: the code round a card is tried by hand.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync(new URL("../../app/javascript/radiant_ck_editor_filter/surroundings.js", import.meta.url), "utf8")
const { MARK, samePlace, marked } = await import(`data:text/javascript,${encodeURIComponent(source)}`)
const SHOWN = "<div class=\"a\">\n    <p>\n        Two words\n    </p>\n    <r:title />\n</div>"

test("a place is the same however the code is spaced", () => {
  const rest = (before) => SHOWN.slice(samePlace(before, SHOWN))
  assert.equal(rest("<div class=\"a\"><p>Two w"), "ords\n    </p>\n    <r:title />\n</div>")
  assert.equal(rest("<div class=\"a\"><p>Two "), "words\n    </p>\n    <r:title />\n</div>")
  assert.equal(rest("<div class=\"a\"><p>Two"), " words\n    </p>\n    <r:title />\n</div>")
  assert.equal(rest("<div class=\"a\"><p>Two words</p>"), "<r:title />\n</div>")
  assert.equal(samePlace("", SHOWN), 0)
  assert.equal(samePlace(`${SHOWN} and more`, SHOWN), SHOWN.length)
})

test("the mark goes where the cursor is, or before the tag it's in", () => {
  const at = (code) => marked(code.replace("|", ""), code.indexOf("|")).replace(MARK, "|")
  assert.equal(at("<p>One t|wo</p>"), "<p>One t|wo</p>")
  assert.equal(at("<p>One</p><div cla|ss=\"a\">x</div>"), "<p>One</p>|<div class=\"a\">x</div>")
  assert.equal(at("<p>One</|p>"), "<p>One|</p>")
  assert.equal(at("<r:children:each by=\"a > b|\">x</r:children:each>"), "|<r:children:each by=\"a > b\">x</r:children:each>")
  assert.equal(at("a <!-- <b>x</b> | --> c"), "a |<!-- <b>x</b>  --> c")
  assert.equal(at("1 < 2 and |so on"), "1 < 2 and |so on")
})
