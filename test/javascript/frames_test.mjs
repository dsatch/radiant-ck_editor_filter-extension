// The rules of frames (radius.js), with Node's own test runner:
// node --test test/javascript.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync(new URL("../../app/javascript/radiant_ck_editor_filter/radius.js", import.meta.url), "utf8")
const { markForEditor, restoreRadiusTags, frameOf, frameTag, changes } = await import(`data:text/javascript,${encodeURIComponent(source)}`)

const marked = (html) => markForEditor(html, (text) => text, () => null, true)
const frames = (html) => marked(html).split("<radius-frame").length - 1
const MEMBERS = "<r:if_member>\n<p>Hello</p>\n</r:if_member>"

test("tags round whole blocks are a frame, and come back as they were", () => {
  const text = `${MEMBERS}\n<r:unless_member>\n<h2>Join us</h2><ul><li>One</li></ul>\n</r:unless_member>`
  assert.equal(frames(text), 2)
  assert.ok(!changes(text, restoreRadiusTags(marked(text))))
  assert.equal(frames(`<div>${MEMBERS}</div>`), 1)
  assert.equal(frames(`<table><tr><td>${MEMBERS}</td></tr></table>`), 1)
  assert.equal(frames('<r:if_member group="12, 18"><r:adverts /></r:if_member>'), 1)
})

test("a frame in a frame closes in order", () => {
  const text = `<r:if_member><r:unless_member group="12"><p>x</p></r:unless_member></r:if_member>`
  assert.equal(frames(text), 2)
  assert.equal(restoreRadiusTags(marked(text)).replace(/\n/g, ""), text)
})

test("spaces beside a frame's tags don't count, but those in a sentence do", () => {
  assert.ok(!changes("<r:if_member>\n<r:adverts />\n</r:if_member>", "<r:if_member><r:adverts /></r:if_member>"))
  assert.ok(changes("<p><r:name /> <r:if_member>x</r:if_member></p>", "<p><r:name /><r:if_member>x</r:if_member></p>"))
})

test("anything else stays as it was", () => {
  for (const text of ["<p>Hi <r:if_member>there</r:if_member></p>", "<r:if_member>Words</r:if_member>", "<r:if_member><b>Bold</b></r:if_member>",
    "<r:if_member></r:if_member>", "<ul><r:if_member><li>One</li></r:if_member></ul>", "<r:if_member><div></r:if_member></div>",
    "<r:if_reader><p>x</p></r:if_reader>", `<r:if_member group='12'><p>x</p></r:if_member>`, "<r:if_member><p>x</p>"]) assert.equal(frames(text), 0, text)
  assert.equal(markForEditor(MEMBERS, (text) => text).includes("radius-frame"), false)
})

test("a frame round something that would change is boxed, and the frame stays", () => {
  const text = "<r:if_member><p>Kept</p><ul><r:each><li>x</li></r:each></ul></r:if_member>"
  const moved = (html) => html.replace(/<ul>(<radius-tag[^>]*><\/radius-tag>)/g, "$1<ul>")
  const given = markForEditor(text, moved, () => null, true)
  assert.match(given, /<radius-frame[^>]*><radius-within><p>Kept<\/p><ul><radius-box/)
})

test("a frame's tag says who it's for", () => {
  assert.deepEqual(frameOf('<r:unless_member group="12, 18">'), { others: true, groups: "12, 18" })
  assert.equal(frameOf("<r:if_reader>"), null)
  for (const tag of ["<r:if_member>", '<r:unless_member group="Committee">']) assert.equal(frameTag(frameOf(tag)), tag)
})
