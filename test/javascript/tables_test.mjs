// What tables.js does to a table's HTML, as radius_test.mjs has it for
// Radius tags.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync(new URL("../../app/javascript/radiant_ck_editor_filter/tables.js", import.meta.url), "utf8")
const { tablesIn, tablesOut } = await import(`data:text/javascript,${encodeURIComponent(source)}`)
const ROW = "<tbody><tr><td>1</td><td>2</td></tr></tbody></table>"

test("columns in pixels become shares, and the table keeps its width", () => {
  assert.equal(tablesIn(`<table><colgroup><col width="100"><col class="k" style="width: 300px; color: red" /></colgroup>${ROW}`),
    `<table style="width:400px"><colgroup><col style="width:25%"><col class="k" style="color: red;width:75%"></colgroup>${ROW}`)
  assert.equal(tablesIn(`<table style="width:50%"><caption>Hi</caption>\n<colgroup><col width=100 span=2><col width="200"></colgroup>${ROW}`),
    `<table style="width:50%"><caption>Hi</caption>\n<colgroup><col span=2 style="width:25%"><col style="width:50%"></colgroup>${ROW}`)
})

test("columns with no widths are left out", () => {
  assert.equal(tablesIn(`<table class="x">\n<colgroup>\n<col />\n<col />\n</colgroup>${ROW}`), `<table class="x">\n${ROW}`)
})

test("columns that are shares, and tables without any, stay as they are", () => {
  for (const html of [`<table><colgroup><col style="width:30%"><col style="width:70%"></colgroup>${ROW}`, `<table width="300">${ROW}`, "<p>No table</p>"]) {
    assert.equal(tablesIn(html), html)
    assert.equal(tablesOut(html), html)
  }
})

test("a caption comes before the columns, and an empty one goes", () => {
  const columns = '<colgroup><col style="width:30%;"><col style="width:70%;"></colgroup>'
  assert.equal(tablesOut(`<table>${columns}<caption>Hi</caption>${ROW}`), `<table><caption>Hi</caption>${columns}${ROW}`)
  assert.equal(tablesOut(`<table>${columns}<caption>&nbsp;</caption>${ROW}`), `<table>${columns}${ROW}`)
})
