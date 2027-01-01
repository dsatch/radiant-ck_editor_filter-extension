// The rules of other extensions' forms (extension_forms.js), with Node's own
// test runner: node --test test/javascript.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync(new URL("../../app/javascript/radiant_ck_editor_filter/extension_forms.js", import.meta.url), "utf8")
const { extensionForm } = await import(`data:text/javascript,${encodeURIComponent(source)}`)

const LISTS = { groups: [[12, "Northern branch"], [15, "Southern branch"]], officers: [["president", "President"], ["secretary", "Secretary"]], sections: [["/news/", "News"]] }
const JOINED = { and: "%{first} and %{last}", gone: "%{value}, which isn't there" }
const form = (given) => extensionForm({ words: {}, ...given }, LISTS, JOINED)
const plain = (code) => code.replace(/\s+/g, " ").replace(/ ?\/>/g, "/>").replace(/> </g, "><").trim()
// The choices the code is read as, if they write the same code again.
const back = (one, code) => {
  const values = one.read(plain(code))
  return values && plain(one.write(values)) === plain(code) ? values : null
}

const officer = form({
  code: '<r:group id="%{group}"><r:%{role}:reader>%{show}</r:%{role}:reader></r:group>',
  fields: {
    role: { type: "menu", list: "officers" }, group: { type: "menu", list: "groups" },
    show: { type: "ticks", options: { name: "<r:name />", phone: "<r:phone />", email: "<r:email />" }, start: ["name"], required: true, join: "<br />\n", several: "\n<p>%{ticked}</p>\n" }
  },
  warn: { show: ["phone", "email"] },
  words: { said: "%{role} of %{group}: %{show}", warning: "Seen by all", fields: { role: { label: "Officer" }, show: { options: { name: "name", phone: "phone number", email: "email address" } } } }
})
const files = form({
  code: "%{as}", here: true, block: true,
  fields: {
    as: { type: "choice", options: { list: "<ul>\n<r:assets:each%{kind}%{order}>\n  <li><r:asset:link /></li>\n</r:assets:each>\n</ul>", pictures: '<r:assets:each extensions="jpg|png"%{order}>\n<r:asset:image />\n</r:assets:each>' } },
    kind: { type: "menu", options: { all: "", pdf: ' extensions="pdf"' } },
    order: { type: "menu", options: { page: "", title: ' by="title" order="asc"' } }
  }
})

test("a form knows its own code again", () => {
  for (const show of [["name"], ["phone"], ["name", "email"], ["name", "phone", "email"]]) {
    const values = { role: "secretary", group: 12, show }
    assert.deepEqual(back(officer, officer.write(values)), { ...values, group: "12" })
  }
  for (const as of ["list", "pictures"]) for (const kind of ["all", "pdf"]) for (const order of ["page", "title"]) {
    const found = back(files, files.write({ as, kind, order }))
    assert.deepEqual([found.as, found.order], [as, order])
    if (as === "list") assert.equal(found.kind, kind)
  }
})

test("code it would write differently isn't its own", () => {
  for (const code of ['<r:group id="12"><r:president:reader><r:phone /><r:name /></r:president:reader></r:group>',
    '<r:group id="12"><r:president:reader><r:name /></r:secretary:reader></r:group>', '<r:group id="12"><r:homepage:reader><r:name /></r:homepage:reader></r:group>',
    '<r:group id="12"><r:president:reader></r:president:reader></r:group>']) {
    const values = back(officer, code)
    assert.ok(!values || officer.missing(values), code)
  }
  assert.equal(back(files, '<ul><r:assets:each limit="2"><li><r:asset:link /></li></r:assets:each></ul>'), null)
})

test("a list can have a blank choice, and a number in a sentence stays one", () => {
  const conference = form({ code: "<r:conference%{which}><r:prices /></r:conference>", fields: { which: { type: "menu", list: "groups", blank: true, code: ' id="%{value}"' } },
    words: { said: "%{which}", fields: { which: { blank: "The next one" } } } })
  assert.equal(conference.write(conference.start), "<r:conference><r:prices /></r:conference>")
  assert.equal(conference.say(conference.start), "The next one")
  assert.equal(back(conference, '<r:conference id="15"><r:prices /></r:conference>').which, "15")
  assert.equal(back(conference, "<r:conference><r:prices /></r:conference>").which, "")
  assert.equal(conference.say({ which: "99" }), "99, which isn't there")
  const topics = form({ code: '<r:topics limit="%{number}" />', fields: { number: { type: "number", start: 5 } } })
  assert.equal(back(topics, '<r:topics limit="8"/>').number, 8)
  assert.ok(topics.missing({ number: 0 }))
  const search = form({ code: "<r:search:form%{below} />", fields: { below: { type: "menu", list: "sections", blank: true, code: ' below="%{value}"' } } })
  assert.equal(back(search, '<r:search:form below="/news/" />').below, "/news/")
  assert.equal(back(search, '<r:search:form below="/old/" />'), null)
})

test("what it says, and what's missing", () => {
  const values = { role: "secretary", group: 12, show: ["phone", "email"] }
  assert.equal(officer.say(values), "Secretary of Northern branch: phone number and email address")
  assert.deepEqual(officer.missing(officer.start), { label: "Officer" })
  assert.equal(officer.missing(values), false)
  assert.ok(officer.missing({ ...values, show: [] }))
  assert.deepEqual([officer.warns(values), officer.warns({ ...values, show: ["name"] })], [true, false])
})

test("fields show only while the code has a place for them, and several lines are a block", () => {
  assert.deepEqual([...files.used({ as: "list", kind: "all", order: "page" })], ["as", "kind", "order"])
  assert.deepEqual([...files.used({ as: "pictures", kind: "all", order: "page" })], ["as", "order"])
  const values = { role: "secretary", group: 12, show: ["phone"] }
  assert.deepEqual([officer.block(values), officer.block({ ...values, show: ["name", "phone"] }), files.block(files.start)], [false, true, true])
})
