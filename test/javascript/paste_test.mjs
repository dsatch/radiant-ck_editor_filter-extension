// How the lines of a pasted PDF are joined (paste.js), as radius_test.mjs
// has it for Radius tags. What needs a browser isn't tested here.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync(new URL("../../app/javascript/radiant_ck_editor_filter/paste.js", import.meta.url), "utf8")
const { joinLines, withoutHost } = await import(`data:text/javascript,${encodeURIComponent(source)}`)

test("the lines of a paragraph are joined, and paragraphs stay apart", () => {
  assert.equal(joinLines(`Durability of cypress
Macrocarpa heartwood is moderately durable, and has been used for farm
buildings, gates and joinery since it was first planted. The sapwood is not
durable and should be treated.
Lusitanica is similar in most ways, though its colour is paler and it grows
better on sites where canker is a problem.`),
  `Durability of cypress

Macrocarpa heartwood is moderately durable, and has been used for farm buildings, gates and joinery since it was first planted. The sapwood is not durable and should be treated.

Lusitanica is similar in most ways, though its colour is paler and it grows better on sites where canker is a problem.`)
})

test("a word broken by a hyphen is mended, and one that has a hyphen keeps it", () => {
  assert.equal(joinLines("The trees were measured for diameter at breast height, and the infor-\nmation was kept for a long-\nterm study."),
    "The trees were measured for diameter at breast height, and the information was kept for a long-term study.")
  assert.equal(joinLines("This was the first of the trials that were planted over the years 1984-\n1990 by the group in the north of the district."),
    "This was the first of the trials that were planted over the years 1984-1990 by the group in the north of the district.")
})

test("a numbered heading starts its own line", () => {
  assert.equal(joinLines("This chapter describes the grades that are used for timber in New Zealand, and\nhow the timber is measured before it is sold, with examples from each region.\n3.1 Measuring"),
    "This chapter describes the grades that are used for timber in New Zealand, and how the timber is measured before it is sold, with examples from each region.\n\n3.1 Measuring")
})

test("letters a PDF joins are separated", () => {
  assert.equal(joinLines("The \ufb01rst \ufb02oor"), "The first floor")
})

test("a list in a PDF keeps its items apart, each joined", () => {
  assert.equal(joinLines("The following should be checked before the timber is ordered from a mill:\n• the grade, and whether it is suitable for the use that it has been bought\nfor\n• the moisture content"),
    "The following should be checked before the timber is ordered from a mill:\n\n• the grade, and whether it is suitable for the use that it has been bought for\n\n• the moisture content")
})

test("lines that a page's width didn't break are left alone", () => {
  for (const text of [
    "Kauri Club\n12 Example Street\nRiverton 9822\nNew Zealand",
    "One line",
    "Two lines\n\nwith a space between",
    "Shall I compare thee to a summer's day?\nThou art more lovely and more temperate:\nRough winds do shake the darling buds of May,\nAnd summer's lease hath all too short a date:",
    "Macrocarpa heartwood, 100 x 50, dressed\nLusitanica heartwood, 100 x 50, dressed\nRedwood heartwood, 150 x 50, sawn only\nTotara heartwood, 100 x 100, sawn posts",
    `${"This is a whole paragraph that was typed on a single line. ".repeat(5).trim()}\n${"Another paragraph on its own line, and nearly as long as it. ".repeat(5).trim()}`
  ]) assert.equal(joinLines(text), text)
})

test("a link to the site's own page goes without its address", () => {
  const hosts = ["localhost:3321", "www.example.org"]
  for (const [href, kept] of [
    ["http://localhost:3321/adverts/", "/adverts/"],
    ["https://example.org/adverts/?page=2#top", "/adverts/?page=2#top"],
    ["http://WWW.Example.org", "/"],
    ["https://www.example.org?q=oak", "/?q=oak"],
    ["http://localhost:3000/adverts/", "http://localhost:3000/adverts/"],
    ["https://shop.example.org/", "https://shop.example.org/"],
    ["https://example.org.nz/", "https://example.org.nz/"],
    ["mailto:kim@example.org", "mailto:kim@example.org"],
    ["/adverts/", "/adverts/"],
    ["<r:find id='12'><r:path/></r:find>", "<r:find id='12'><r:path/></r:find>"]
  ]) assert.equal(withoutHost(href, hosts), kept)
  assert.equal(withoutHost("http://localhost:3321/", []), "http://localhost:3321/")
})
