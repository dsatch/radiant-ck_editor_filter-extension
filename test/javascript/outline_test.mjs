// The rules of tags inside tags (outline.js), with Node's own test runner:
// node --test test/javascript.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const load = async (name) => {
  const source = readFileSync(new URL(`../../app/javascript/radiant_ck_editor_filter/${name}.js`, import.meta.url), "utf8")
  return import(`data:text/javascript,${encodeURIComponent(source)}`)
}
const { tokenize } = await load("radius")
const { outliner, readTree, writeTree, isNest, startingAt, moveLine, removeLine, wrapLine, addLine, visible, TOP, shown, unitOf, dressOf, putAfter, putIn, takeOut, asList, alike, rename } = await load("outline")

const kind = (name, job, given = {}) => ({ name, job, write: name, fields: {}, words: { name, said: name }, ...given })
const KINDS = [
  kind("find", "go", { to: "page", fields: { id: { type: "page", required: true, instead: ["path"] } }, words: { name: "A page", said: "the page: %{id}" } }),
  kind("parent", "go", { in: "page", to: "page", words: { name: "Above", said: "the page above it" } }),
  kind("children:each", "each", { in: "page", to: "page", fields: { order: { type: "order", start: "published_at desc" }, limit: { type: "number" } },
    words: { name: "Each page below", said: "page below %{whose}, %{order}%{limit}", fields: { limit: { said: ", up to %{value}" } } } }),
  kind("aggregate", "go", { to: "pages", with: "each", job_with: "each", fields: { ids: { type: "pages" } }, words: { name: "Several", said: "together: %{ids}", said_with: "of: %{ids}" } }),
  kind("if_content", "if", { in: "page", opposite: true, fields: { part: { type: "text" } }, words: { name: "Part", said: "it has %{part}", said_not: "it has no %{part}" } }),
  kind("title", "show", { in: "page", words: { name: "Its title", said: "its title" } }),
  kind("link", "show", { in: "page", fields: { words: { type: "inside" } }, words: { name: "A link", said: "a link to it%{words}", fields: { words: { said: ", saying %{value}" } } } }),
  kind("content", "show", { in: "page", fields: { part: { type: "text" } }, words: { name: "A part", said: "all of its %{part}", fields: { part: { blank: "main text" } } } }),
  kind("truncated", "show", { in: "page", with: "content", fields: { words: { type: "number", start: 30 }, part: { type: "text", of: "with" } },
    words: { name: "Start", said: "the first %{words} words", said_with: "the first %{words} words of its %{part}", fields: { part: { blank: "main text" } } } }),
  kind("group", "go", { to: "group", fields: { id: { type: "menu", list: "groups" } }, words: { name: "A group", said: "the group: %{id}", place: "a group" } }),
  kind("group:name", "show", { in: "group", write: "name", words: { name: "Its name", said: "the group's name" } }),
  kind("%{role}:reader", "go", { in: "group", to: "person", fields: { role: { type: "name", list: "officers" } }, words: { name: "An officer", said: "its %{role}" } }),
  kind("reader:name", "show", { in: "person", write: "name", words: { name: "Their name", said: "their name" } }),
  kind("reader:phone", "show", { in: "person", write: "phone", words: { name: "Their phone number", said: "their phone number" } })
]
const NAMES = ["find", "parent", "children", "children:each", "aggregate", "aggregate:each", "if_content", "unless_content", "title", "link", "content", "truncated",
  "group", "group:name", "secretary", "secretary:reader", "president", "president:reader", "reader", "reader:name", "reader:phone", "message:title"]
const LISTS = { groups: [[18, "Committee"]], officers: [["president", "president"], ["secretary", "secretary"]] }
const words = { choose: "choose one", it: "it", this_page: "this page", gone: "%{value}, gone", link_to: "link to %{address}", html: { ul: "list" }, orders: { values: ["", "published_at desc"], said: ["as set", "newest first"] } }
const rules = outliner({ kinds: KINDS, names: NAMES, words, lists: LISTS, title: (id) => `Page ${id}` })

const treeOf = (code) => readTree(tokenize(code))
// Each line, indented under the one it's in.
const lines = (code, around = TOP) => {
  const visit = (nodes, where, depth) => visible(nodes).flatMap((node) => {
    const found = rules.look(node, where)
    return [`${"  ".repeat(depth)}${found.job} ${rules.say(node, found)}${found.needs ? ` NEEDS ${found.needs}` : ""}`, ...(found.children ? visit(found.children, found.around, depth + 1) : [])]
  })
  return visit(treeOf(code), around, 0)
}
const OFFICER = '<r:group id="18"><r:secretary:reader><r:phone /></r:secretary:reader></r:group>'
const LIST = '<ul>\n  <r:find id="10">\n    <r:children:each by="published_at"  order=\'desc\' status="all">\n      <li><r:link />, <r:parent:title/><br/>\n<r:truncated words="12"><r:content part="intro" /></r:truncated></li>\n    </r:children:each>\n  </r:find>\n</ul>'

test("code comes back exactly as it was", () => {
  for (const code of [OFFICER, LIST, "<r:parent><a class='x' href=\"<r:url />\">Up &raquo;</a></r:parent>", "<r:if_content  part='a' ><r:content part='a'/></r:if_content >"]) {
    assert.equal(writeTree(treeOf(code)), code)
  }
})

test("what can't all be read isn't an outline", () => {
  for (const code of ["<r:find id=\"1\"><p></r:find></p>", "<r:find id=\"1\"><r:title />", "<r:find id=\"1\"><table><tr><td><r:title /></td></tr></table></r:find>",
    "<r:mailer:form name=\"x\"><r:title /></r:mailer:form>", "<r:find id=1><r:title /></r:find>", "<r:find id=\"1\"><!-- x --><r:title /></r:find>"]) assert.equal(treeOf(code), null, code)
})

test("tags inside a tag, or a list a tag makes, are worth one, and writing isn't", () => {
  const nest = (code) => isNest(treeOf(code))
  assert.ok(nest(OFFICER))
  assert.ok(nest(LIST))
  assert.ok(nest('<r:find id="1"><a href="<r:path />">A page</a></r:find>'), "a link's address is a tag")
  for (const code of ["<r:title />", "<r:link>Words</r:link>", "<p><r:find id=\"1\"><r:title /></r:find></p>", "<ul><li><r:title /></li></ul>", `${OFFICER}${OFFICER}`,
    `<r:if_content><p>${"word ".repeat(20)}</p><r:title /></r:if_content>`]) assert.ok(!nest(code), code)
})

test("each tag is said by what it does where it is", () => {
  assert.deepEqual(lines(OFFICER), ["go the group: Committee", "  go its secretary", "    show their phone number"])
  assert.deepEqual(lines(LIST).map((line) => line.trim()), ["html list", "go the page: Page 10", 'each page below Page 10, newest first (status="all")', "html li", "show a link to it", "words “,”",
    "show the page above it, its title", "html br", "show the first 12 words of its intro"])
  assert.deepEqual(lines('<r:group id="18"><r:name /><r:secretary:reader><r:name /></r:secretary:reader></r:group>'), ["go the group: Committee", "  show the group's name", "  go its secretary", "    show their name"])
  assert.deepEqual(lines('<r:aggregate ids="4; 6"><r:each><r:title /></r:each></r:aggregate>'), ["each of: Page 4, Page 6", "  show its title"])
  assert.deepEqual(lines('<r:unless_content part="a"><r:weather a="b"><r:link>Go</r:link></r:weather></r:unless_content>'), ["if it has no a", '  tag weather a="b"', "    show a link to it, saying Go"])
})

test("a name of several parts, and a date's format, are said without gaps", () => {
  assert.deepEqual(lines("<r:parent><r:group:name /></r:parent>"), ["go the page above it", "  show the group, the group's name"])
  const date = kind("date", "show", { in: "page", fields: { format: { type: "menu", options: { "%B %Y": "%B %Y" } } }, words: { name: "Date", said: "its date, %{format}", fields: { format: { options: { "%B %Y": "month and year" } } } } })
  const one = outliner({ kinds: [date], names: ["date"], words, lists: {} })
  assert.equal(one.say(treeOf('<r:date format="%B %Y" />')[0]), "its date, month and year")
  assert.equal(one.say(treeOf('<r:date format="%-d %b, %Y" />')[0]), "its date, 1 Aug, 2026")
})

test("a tag with nothing round it to go to where it works says so", () => {
  assert.deepEqual(lines('<r:group id="18"><r:phone /></r:group>'), ["go the group: Committee", "  show their phone number NEEDS person"])
  assert.deepEqual(lines("<r:title />", startingAt(rules, ['<r:group id="18">'])), ["show its title"])
  assert.deepEqual(lines("<r:phone />", startingAt(rules, ['<r:group id="18">', "<r:president:reader>"])), ["show their phone number"])
  assert.deepEqual(lines("<r:weather><r:phone /></r:weather>"), ["tag weather", "  tag phone"])
})

test("only what fits is offered", () => {
  const names = (around, round) => rules.offers(around, round).map(({ name }) => name)
  const group = startingAt(rules, ['<r:group id="18">']), person = startingAt(rules, ['<r:group id="18">', "<r:secretary:reader>"])
  assert.deepEqual(names(TOP), ["find", "parent", "children:each", "aggregate", "if_content", "title", "link", "content", "truncated", "group"])
  assert.deepEqual(names(group), ["find", "aggregate", "group", "group:name", "%{role}:reader"])
  assert.deepEqual(names(person), ["find", "aggregate", "group", "reader:name", "reader:phone"])
  assert.deepEqual(names(TOP, true), ["find", "parent", "children:each", "aggregate", "if_content", "group"])
})

test("a change writes only its own part", () => {
  const changed = (code, key, value, path = []) => {
    const tree = treeOf(code)
    let node = visible(tree)[0], around = TOP
    for (const at of path) { const found = rules.look(node, around); around = found.around; node = visible(found.children)[at] }
    rules.change(node, rules.look(node, around), key, value)
    return writeTree(tree)
  }
  assert.equal(changed(OFFICER, "role", "president", [0]), OFFICER.replaceAll("secretary", "president"))
  assert.equal(changed(LIST, "limit", "5", [0, 0]), LIST.replace(/<r:children:each[^>]*>/, '<r:children:each by="published_at" order="desc" status="all" limit="5">'))
  assert.equal(changed('<r:find path="/a/"><r:title/></r:find>', "id", 7), '<r:find id="7"><r:title/></r:find>')
  assert.equal(changed('<r:if_content part="a">x</r:if_content>', "not", true), '<r:unless_content part="a">x</r:unless_content>')
  assert.equal(changed('<r:unless_content part="a">x</r:unless_content>', "not", "not"), '<r:unless_content part="a">x</r:unless_content>')
  assert.equal(changed("<r:link />", "words", "Read & see"), "<r:link>Read &amp; see</r:link>")
  assert.equal(changed("<r:link>Read</r:link>", "words", ""), "<r:link />")
  assert.equal(changed('<r:truncated words="9"><r:content /></r:truncated>', "part", "intro"), '<r:truncated words="9"><r:content part="intro" /></r:truncated>')
})

test("lines go in, round, up, down and out", () => {
  const make = (name) => rules.make(KINDS.find((one) => one.name === name))
  const tree = treeOf(OFFICER), group = tree[0], officer = group.children[0]
  addLine(officer.children, make("reader:name"), officer.children[0])
  assert.match(writeTree(tree), /<r:phone \/> <r:name \/><\/r:secretary/)
  assert.ok(moveLine(officer.children, officer.children[0], 1))
  assert.match(writeTree(tree), /<r:name \/> <r:phone \/>/)
  removeLine(group.children, officer, officer.children)
  assert.equal(writeTree(tree), '<r:group id="18"><r:name /> <r:phone /></r:group>')
  removeLine(group.children, group.children[2])
  assert.equal(writeTree(tree), '<r:group id="18"><r:name /></r:group>')
  wrapLine(tree, group, rules.makeHtml("p"))
  assert.equal(writeTree(tree), '<p><r:group id="18"><r:name /></r:group></p>')
  assert.equal(writeTree([make("aggregate")]), "<r:aggregate><r:each></r:each></r:aggregate>")
  assert.equal(writeTree([make("truncated")]), '<r:truncated words="30"><r:content /></r:truncated>')
  assert.equal(writeTree([make("%{role}:reader")]), "<r:president:reader></r:president:reader>")
})

test("a list says whose pages it has", () => {
  const first = (code) => lines(code).find((line) => line.trim().startsWith("each")).trim()
  assert.equal(first("<r:children:each><r:title /></r:children:each>"), "each page below this page, as set")
  assert.equal(first('<r:if_content><r:find id="7"><r:children:each><r:title /></r:children:each></r:find></r:if_content>'), "each page below Page 7, as set")
  assert.equal(first('<r:find id="7"><r:parent><r:children:each><r:title /></r:children:each></r:parent></r:find>'), "each page below it, as set")
  assert.equal(rules.summary(treeOf('<r:find id="7"><r:children:each><r:title /></r:children:each></r:find>')).steps[1][1], "page below it, as set")
})

// Hidden HTML. LINKS has a list in a page, and each tag in it by its name.
const LINKS = '<r:find id="10"><ul class="x"><r:children:each><li><r:link /></li></r:children:each></ul></r:find>'
const tagIn = (nodes, name) => nodes.flatMap((node) => node.name === name ? [node] : node.children ? [tagIn(node.children, name)] : []).find(Boolean)
const made = (name) => ({ type: "tag", name, attrs: [], children: null })
const after = (code, run) => { const tree = treeOf(code); run(tree, (name) => tagIn(tree, name)); return writeTree(tree) }

test("HTML that's only how things look is left out, and links and pictures aren't", () => {
  const names = (code, all) => shown(treeOf(code), all).map(({ name, text }) => name || text)
  assert.deepEqual(names('<p>Ring <b><r:name /></b><br /><a href="/">us</a></p><img src="x" />'), ["Ring ", "name", "a", "img"])
  assert.deepEqual(names("<p><r:name /></p>", true), ["p"])
  const tree = treeOf(LINKS)
  assert.deepEqual(dressOf(tree, tagIn(tree, "children:each")).map(({ name }) => name), ["ul"])
  assert.deepEqual(dressOf(tree, tagIn(tree, "link")).map(({ name }) => name), ["li"])
  assert.equal(unitOf(tree, tagIn(tree, "children:each")).node.name, "ul")
})

test("what's added goes in the same list item, and after a whole list", () => {
  assert.equal(after(LINKS, (tree, tag) => putAfter(tree, tag("link"), made("date"))), LINKS.replace("<r:link />", "<r:link /> <r:date />"))
  assert.equal(after(LINKS, (tree, tag) => putAfter(tree, tag("children:each"), made("title"))), LINKS.replace("</ul>", "</ul><r:title />"))
  assert.equal(after("<h3><r:title /></h3><r:date />", (tree, tag) => putAfter(tree, tag("title"), made("link"), tag("date"))), "<h3><r:title /></h3><r:link /><r:date />")
  assert.equal(after("<p>Ring <r:name /> <r:phone /></p>", (tree, tag) => putAfter(tree, tag("name"), made("title"), tag("phone"))), "<p>Ring <r:name /> <r:title /> <r:phone /></p>")
  assert.equal(after("<ul><r:a /><r:b /></ul>", (tree, tag) => putAfter(tree, tag("a"), made("c"), tag("b"))), "<ul><r:a /><li><r:c /></li><r:b /></ul>")
  assert.equal(after("<p><r:title /></p>", (tree, tag) => putAfter(tree, tag("title"), rules.makeHtml("ul"))), "<p><r:title /></p><ul></ul>")
  assert.equal(after("<r:x><li></li></r:x>", (tree, tag) => putIn(tag("x").children, made("date"))), "<r:x><li><r:date /></li></r:x>")
  assert.equal(after("<r:x><ul></ul></r:x>", (tree, tag) => putIn(tag("x").children, made("date"))), "<r:x><ul><li><r:date /></li></ul></r:x>")
})

test("bullets go with their list, and nothing else does", () => {
  assert.equal(after(LINKS, (tree, tag) => takeOut(tree, tag("children:each"))), '<r:find id="10"></r:find>')
  assert.equal(after(LINKS, (tree, tag) => takeOut(tree, tag("link"))), '<r:find id="10"><ul class="x"><r:children:each></r:children:each></ul></r:find>')
  assert.equal(after("<p>Ring <b><r:name /></b></p>", (tree, tag) => takeOut(tree, tag("name"))), "<p>Ring </p>")
  assert.equal(after(LINKS, (tree, tag) => takeOut(tree, tag("find"), tag("find").children)), LINKS.replace(/^<r:find[^>]*>|<\/r:find>$/g, ""))
})

test("hidden HTML is passed over by a move", () => {
  assert.equal(after("<r:link /><br /><r:date />", (tree, tag) => assert.ok(moveLine(tree, tag("link"), 1, false))), "<r:date /><br /><r:link />")
  assert.equal(after("<r:link /><br />", (tree, tag) => assert.ok(!moveLine(tree, tag("link"), 1, false))), "<r:link /><br />")
})

test("a list can be made, and changed to another kind with its class kept", () => {
  const each = rules.make(KINDS.find(({ name }) => name === "children:each"))
  assert.equal(writeTree([asList(each, each.children, made("link"))]), '<ul><r:children:each by="published_at" order="desc"><li><r:link /></li></r:children:each></ul>')
  assert.equal(after(LINKS, (tree, tag) => rename(tag("ul"), "ol")), LINKS.replace("<ul", "<ol").replace("</ul", "</ol"))
  assert.ok(alike({ type: "html", name: "h3" }).includes("p"))
  assert.equal(alike({ type: "html", name: "li" }), null)
})
