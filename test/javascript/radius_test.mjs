// The Radius tag rules of the editor's script (radius.js), with Node's own
// test runner: node --test test/javascript. The script is read as text and
// imported as a module, whatever Node makes of a .js file.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync(new URL("../../app/javascript/radiant_ck_editor_filter/radius.js", import.meta.url), "utf8")
const { markRadiusTags, restoreRadiusTags, markForEditor, labelWrittenTags, boxed, changes, radiusLayout,
        attributeTokens, writtenTags } =
  await import(`data:text/javascript,${encodeURIComponent(source)}`)

const TITLE = '<radius-tag data-tag="%3Cr%3Atitle%20%2F%3E"></radius-tag>'

test("a tag in text becomes a label, one between blocks a label alone", () => {
  assert.equal(markRadiusTags("<p>Kia ora <r:title /></p>"), `<p>Kia ora ${TITLE}</p>`)
  assert.equal(markRadiusTags("<div><r:title /><p>x</p></div>"), `<div>${TITLE.replace(">", ' data-alone="1">')}<p>x</p></div>`)
})

test("a comment with a tag in it is a label too, and another comment is left alone", () => {
  assert.equal(markRadiusTags("<p><!--<r:a>--><!-- note --></p>"),
    '<p><radius-tag data-tag="%3C%21--%3Cr%3Aa%3E--%3E"></radius-tag><!-- note --></p>')
})

test("a tag in an attribute becomes a token, and other HTML is left alone", () => {
  assert.equal(markRadiusTags('<p><a href="<r:url />" class="x">Here</a> &amp; <!-- note --></p>'),
    '<p><a href="{radius:%3Cr%3Aurl%20%2F%3E}" class="x">Here</a> &amp; <!-- note --></p>')
  assert.equal(markRadiusTags("<p>No tags, 3 < 4</p>"), "<p>No tags, 3 < 4</p>")
})

test("marking and restoring gives back the text", () => {
  for (const html of ["<p>Kia ora <r:title /> &amp; <r:url /></p>", '<p><a href="<r:url />">Here</a></p>', "<p>Plain</p>",
    `<p><strong><r:find id="1" by='x~(y)*!'>é</r:find></strong></p>`, "<ul><!--<r:each>--><li>x</li><!--</r:each>--></ul>"]) {
    assert.equal(restoreRadiusTags(markRadiusTags(html)), html)
    assert.equal(restoreRadiusTags(boxed(html)), html)
  }
})

test("the paragraph round tags standing alone comes off, and a list item's id", () => {
  const alone = TITLE.replace(">", ' data-alone="1">')
  assert.equal(restoreRadiusTags(`<p>${alone}&nbsp;${alone}</p><ul><li data-list-item-id="e1c5">x</li></ul>`), "<r:title /> <r:title /><ul><li>x</li></ul>")
  assert.equal(restoreRadiusTags(`<p>&nbsp;</p><p>${TITLE}</p><p>Hi ${alone}</p>`), "<p>&nbsp;</p><p><r:title /></p><p>Hi <r:title /></p>")
})

test("tags pasted as words become labels", () => {
  assert.equal(labelWrittenTags("Hi &lt;r:title /&gt; &lt;b&gt; &lt;r:"), `Hi ${TITLE} &lt;b&gt; &lt;r:`)
  assert.equal(restoreRadiusTags(labelWrittenTags("&lt;r:find id=&quot;3&quot;&gt;x&lt;/r:find&gt;")), '<r:find id="3">x</r:find>')
})

test("a tag's layout: what's beside it and the elements it sits in, but not its formatting", () => {
  assert.deepEqual(radiusLayout('<div><r:if_content part="a">\n<p>Hi <b><r:content part="a" /></b>.</p>\n</r:if_content></div>'),
    ['<r:if_content part="a"> in div', '<r:content part="a" /> in div>p', "</r:if_content> in div"])
  assert.deepEqual(radiusLayout('<p>A<br>B <img src="x.png">C <r:title /></p>'), [" <r:title /> in p"])
})

test("the tags in a link's address are tokens in the editor, and shown as they're written", () => {
  const written = "https://example.nz<r:find id='12'><r:path/></r:find>#top"
  const tokens = attributeTokens(written)
  assert.doesNotMatch(tokens, /[<>"']/)
  assert.equal(writtenTags(tokens), written)
  assert.equal(attributeTokens('<r:find id="12"/>'), attributeTokens("<r:find id='12'/>"), "it goes in double quotes")
  assert.equal(attributeTokens("/about"), "/about")
  const html = `<p><a href="${written}">Here</a></p>`
  assert.equal(restoreRadiusTags(markRadiusTags(html)), html)
  assert.equal(restoreRadiusTags(`<a href="${tokens}">`), `<a href="${written}">`)
})

test("what CKEditor 5 moved, dropped or changed is found", () => {
  const found = [
    ["<p>Kia ora <r:title /></p>", "<p>Kia ora<r:title /></p>"],
    ['<r:snippet name="footer" />', ""],
    ["<ul><r:a><li>x</li></r:a></ul>", "<r:a><ul><li>x</li></ul></r:a>"],
    ["<ul><!--<r:a>--><li>x</li><!--</r:a>--></ul>", "<!--<r:a>--><ul><li>x</li></ul><!--</r:a>-->"],
    ['<p><a href="<r:url />">x</a></p>', "<p><a>x</a></p>"],
    ["<p>x</p>", "<p>x <r:title /></p>"],
    ["<p><r:title /> <r:url /></p>", "<p><r:title /><r:url /></p>"],
    ["<table><caption>Mine</caption><tr><td>a</td></tr></table>", "<table><tr><td>a</td></tr></table>"],
    ['<figure><img src="a"><img src="b"></figure>', '<figure><img src="a"></figure>'],
    ['<figure><a href="/x"><img src="a"></a></figure>', '<figure><img src="a"></figure>']
  ]
  for (const [before, after] of found) assert.ok(changes(before, after), before)
})

test("what CKEditor 5 changes that doesn't matter is let through", () => {
  const same = [
    ["<r:a>\n<p><r:link /></p>\n</r:a>", "<r:a><p><r:link /></p></r:a>"],
    ["<p>A <b>B <r:title /></b></p>", "<p>A <strong>B <r:title /></strong></p>"],
    ['<p><span style="font-weight: bold"><r:title /></span></p>', "<p><strong><r:title /></strong></p>"],
    ['<p><a name="top"><r:title /></a></p>', '<p><a id="top"></a><r:title /></p>'],
    ["<table><tr><td><r:title /></td></tr></table>", '<figure class="table"><table><tbody><tr><td><r:title /></td></tr></tbody></table></figure>'],
    ["<p>Hello <r:title /></p>", "<p>Hello&nbsp;<r:title /></p>"],
    ['<p><a href="/x">a <b>b</b></a></p>', '<p><a href="/x">a </a><a href="/x"><strong>b</strong></a></p>'],
    ['<p>x<a href="/x"></a></p>', "<p>x</p>"]
  ]
  for (const [before, after] of same) assert.ok(!changes(before, after), before)
})

// As CKEditor does: puts what's straight in a list outside it, and keeps a
// figure's first picture.
const editor = (marked) => marked
  .replace(/<ul>\s*(<radius-(?:tag|box)[^>]*><\/radius-(?:tag|box)>)([^]*?)<\/ul>/g, "$1<ul>$2</ul>")
  .replace(/<figure>(<img[^>]*>)(<img[^>]*>)+<\/figure>/g, "<figure>$1</figure>")
const boxes = (marked) => [...marked.matchAll(/data-html="([^"]*)"/g)].map(([, html]) => decodeURIComponent(html))

test("the smallest part round what would change is boxed, and the rest isn't", () => {
  const list = "<ul><r:each><li><r:link /></li></r:each></ul>"
  const pictures = '<figure><img src="a"><img src="b"></figure>'
  const html = `<h2><r:title /></h2>${list}<p>Words</p><div>${pictures}</div><ul><li>x</li></ul>`
  const marked = markForEditor(html, editor)
  assert.deepEqual(boxes(marked), [list, pictures])
  assert.equal(restoreRadiusTags(editor(marked)), html)
  assert.equal(markForEditor("<p><r:title /></p>", editor), `<p>${TITLE}</p>`)
})

test("a box put round what's beside the part at fault comes off again", () => {
  const list = "<ul><r:each><li>x</li></r:each></ul>"
  const html = `<r:a><p>y</p></r:a>${list}`
  assert.deepEqual(boxes(markForEditor(html, editor)), [list])
})

test("a text the editor can't take any other way is one box", () => {
  const html = "<p>Hi</p> <r:a><p>x</p>"
  assert.deepEqual(boxes(markForEditor(html, (marked) => marked.replace(/<radius-tag.*?<\/radius-tag>/g, ""))), [html])
})

test("a form's code goes in whole: a box, or a label for several tags in one", () => {
  const same = (marked) => marked
  const recognise = (code, away) => code.startsWith("<ul>") && !away ? "box" : code === '<r:find id="3"><r:content /></r:find>' ? "line" : null
  const ul = "<ul><r:children:each><li><r:link /></li></r:children:each></ul>", find = '<r:find id="3"><r:content /></r:find>'
  const marked = markForEditor(`<p>See ${find}</p>${ul}`, same, recognise)
  assert.equal(marked.match(/<radius-tag/g).length, 1)
  assert.equal(marked.match(/<radius-box/g).length, 1)
  assert.equal(restoreRadiusTags(marked), `<p>See ${find}</p>${ul}`)
  assert.doesNotMatch(markForEditor(`<r:find id="9">${ul}</r:find>`, same, recognise), /radius-box/)
  assert.match(markForEditor(`<r:if_children>${ul}</r:if_children>`, same, recognise), /radius-box/)
})
