// The Radius tag rules of the editor's script (radius.js), with Node's own
// test runner: node --test test/javascript. The script is read as text and
// imported as a module, whatever Node makes of a .js file.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync(new URL("../../app/javascript/radiant_ck_editor_filter/radius.js", import.meta.url), "utf8")
const { markRadiusTags, restoreRadiusTags, changedRadiusTag, radiusLayout } =
  await import(`data:text/javascript,${encodeURIComponent(source)}`)

test("a tag in text becomes a marker, one between blocks a block marker", () => {
  assert.equal(markRadiusTags("<p>Kia ora <r:title /></p>"), '<p>Kia ora <code class="radius-tag">&lt;r:title /&gt;</code></p>')
  assert.equal(markRadiusTags('<r:snippet name="footer" />'),
    '<code class="radius-tag radius-block">&lt;r:snippet name=&quot;footer&quot; /&gt;</code>')
  assert.equal(markRadiusTags("<div><r:children:each><p>x</p></r:children:each></div>"),
    '<div><code class="radius-tag radius-block">&lt;r:children:each&gt;</code><p>x</p>' +
    '<code class="radius-tag radius-block">&lt;/r:children:each&gt;</code></div>')
})

test("a tag in an attribute becomes a token, and other HTML is left alone", () => {
  assert.equal(markRadiusTags('<p><a href="<r:url />" class="x">Here</a> &amp; <!-- note --></p>'),
    '<p><a href="{radius:%3Cr%3Aurl%20%2F%3E}" class="x">Here</a> &amp; <!-- note --></p>')
  assert.equal(markRadiusTags("<p>No tags, 3 < 4</p>"), "<p>No tags, 3 < 4</p>")
})

test("what CKEditor writes comes back as the tags, without the block markers' paragraphs or list item ids", () => {
  assert.equal(
    restoreRadiusTags('<p><code class="radius-tag radius-block">&lt;r:snippet name="footer" /&gt;</code></p>' +
      '<p>Kia ora <code class="radius-tag">&lt;r:title /&gt;</code></p>' +
      '<ul><li data-list-item-id="e1c5">x</li></ul><p><a href="{radius:%3Cr%3Aurl%20%2F%3E}">Here</a></p>'),
    '<r:snippet name="footer" /><p>Kia ora <r:title /></p><ul><li>x</li></ul><p><a href="<r:url />">Here</a></p>')
  assert.equal(
    restoreRadiusTags('<p><code class="radius-block radius-tag">&lt;r:if_content part="a"&gt;</code>&nbsp;' +
      '<code class="radius-tag radius-block">&lt;/r:if_content&gt;</code></p>'),
    '<r:if_content part="a"> </r:if_content>')
})

test("a paragraph of its own is kept: an empty one, or one with a tag in text", () => {
  assert.equal(restoreRadiusTags('<p>&nbsp;</p><p><code class="radius-tag">&lt;r:link /&gt;</code></p>'), "<p>&nbsp;</p><p><r:link /></p>")
  assert.equal(restoreRadiusTags('<p>Hi <code class="radius-tag radius-block">&lt;r:title /&gt;</code></p>'), "<p>Hi <r:title /></p>")
})

test("marking and restoring gives back the text", () => {
  for (const html of ["<p>Kia ora <r:title /> &amp; <r:url /></p>", '<p><a href="<r:url />">Here</a></p>', "<p>Plain</p>"]) {
    assert.equal(restoreRadiusTags(markRadiusTags(html).replace(/&quot;/g, '"')), html)
  }
})

test("a tag's layout: what's beside it and the elements it sits in", () => {
  assert.deepEqual(radiusLayout('<div><r:if_content part="a">\n<p>Hi <r:content part="a" />.</p>\n</r:if_content></div>'),
    ['<r:if_content part="a"> in div', ' <r:content part="a" />~ in div>p', "</r:if_content> in div"])
  assert.deepEqual(radiusLayout('<p><a href="<r:url />">x</a></p>'), ["<r:url /> in p>a attribute"])
  // An empty element holds nothing.
  assert.deepEqual(radiusLayout('<p>A<br>B <img src="x.png">C <r:title /></p>'), [" <r:title /> in p"])
})

test("the tags CKEditor 5 moved, dropped or changed are found", () => {
  // What CKEditor 5 did with tags hidden as comments, on 21 December 2026.
  assert.equal(changedRadiusTag("<p>Kia ora <r:title /></p>", "<p>Kia ora<r:title /></p>"), "<r:title />")
  assert.equal(changedRadiusTag('<r:snippet name="footer" />', ""), '<r:snippet name="footer" />')
  assert.equal(changedRadiusTag("<ul><r:children:each><li><r:link /></li></r:children:each></ul>",
    "<r:children:each><ul><li><r:link /></li></ul></r:children:each>"), "<r:children:each>")
  assert.equal(changedRadiusTag("<table><tr><r:children:each><td><r:title /></td></r:children:each></tr></table>",
    '<r:children:each></r:children:each><figure class="table"><table><tbody><tr><td><r:title /></td></tr></tbody></table></figure>'),
    "<r:children:each>")
  assert.equal(changedRadiusTag('<p><a href="<r:url />">x</a></p>', "<p><a>x</a></p>"), "<r:url />")
  assert.equal(changedRadiusTag("<p>x</p>", "<p>x <r:title /></p>"), "<r:title />")
  assert.equal(changedRadiusTag("<p><r:title /> <r:url /></p>", "<p><r:title /><r:url /></p>"), "<r:title />")
})

test("what CKEditor 5 changes around tags that doesn't matter is let through", () => {
  assert.equal(changedRadiusTag("<r:children:each>\n<p><r:link /></p>\n</r:children:each>",
    "<r:children:each><p><r:link /></p></r:children:each>"), null)
  assert.equal(changedRadiusTag("<p>A <b>B <r:title /></b></p>", "<p>A <strong>B <r:title /></strong></p>"), null)
  assert.equal(changedRadiusTag("<table><tr><td><r:title /></td></tr></table>",
    '<figure class="table"><table><tbody><tr><td><r:title /></td></tr></tbody></table></figure>'), null)
  assert.equal(changedRadiusTag("<p>Hello <r:title /></p>", "<p>Hello&nbsp;<r:title /></p>"), null)
  assert.equal(changedRadiusTag('<p><a href="<r:url />">x</a></p>', '<p><a class="y" href="<r:url />">x</a></p>'), null)
  assert.equal(changedRadiusTag("<p>No tags</p>", "<p>Other text</p>"), null)
})
