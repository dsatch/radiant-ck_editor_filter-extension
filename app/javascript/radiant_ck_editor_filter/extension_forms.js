// Forms that other extensions add to "Add from the site" (README, "Forms from
// other extensions"). An extension gives its form as data, not as a script:
// the fields, and the code they write, with %{field} where a field's part
// goes. From that, this writes the code, and knows it again.
//
// The data has:
//   code   - the code
//   fields - by name, each with a type:
//     choice, menu - one of options, each with the code it writes, or one of a
//                    list of the site's, such as its groups
//     ticks        - any of options. join goes between them, and several, with
//                    %{ticked}, round more than one.
//     number       - a whole number from 1
//   block  - it always stands on its own, not in a sentence
//   here   - it's about the page it's on (forms.js)
//   warn   - the choices that bring up the form's warning, by field
//   words  - its name, what it says, and the fields' labels
// A field shows in the form only while the code has a place for it.
//
// No imports, so it can be tested without a browser.

const PLACE = /%\{(\w+)\}/g
const placesIn = (code) => [...code.matchAll(PLACE)].map(([, name]) => name)
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
// Spacing makes no difference, so any is let through; known() checks the rest.
const pattern = (code) => code.trim() ? code.split(/\s+/).map(escaped).join("\\s*").replace(/ ?\\?\/>/g, "\\s*/>") : ""
const BLOCK = /<(?:address|article|aside|blockquote|div|dl|figure|form|h[1-6]|hr|ol|p|pre|section|table|ul)\b/i

export const isBlock = (code) => BLOCK.test(code)
export const filled = (text, given) => text.replace(PLACE, (_all, name) => given[name] ?? "")

export function extensionForm({ code, fields, block = false, here = false, warn = null, words }, lists = {}, joined = {}) {
  const names = Object.keys(fields)
  const listOf = (name) => lists[fields[name].list] || []
  const labels = words.fields || {}
  const start = Object.fromEntries(names.map((name) => {
    const { type, options, blank, start: given } = fields[name]
    const first = type === "ticks" ? [] : type === "number" ? 5 : options && !blank ? Object.keys(options)[0] : ""
    return [name, given ?? first]
  }))

  // What one field writes.
  const part = (name, values) => {
    const field = fields[name], value = values[name]
    if (field.type === "ticks") {
      const ticked = Object.keys(field.options).filter((one) => value.includes(one)).map((one) => field.options[one])
      const all = ticked.join(field.join || "")
      return ticked.length > 1 && field.several ? filled(field.several, { ticked: all }) : all
    }
    if (field.options) return field.options[value] ?? ""
    if (value === "" || value === null) return ""
    return field.code ? filled(field.code, { value }) : String(value)
  }
  const write = (values, from = code) => from.replace(PLACE, (_all, name) => fields[name] ? write(values, part(name, values)) : "")

  // The fields the code has a place for, with these choices.
  const used = (values, from = code, found = new Set()) => {
    for (const name of placesIn(from)) {
      if (!fields[name] || found.has(name)) continue
      found.add(name)
      const field = fields[name]
      if (field.type !== "ticks" && field.options) used(values, field.options[values[name]] ?? "", found)
    }
    return found
  }

  // The code as a pattern, with a slot for each choice it could hold.
  const slots = []
  const source = (from) => {
    let at = 0, made = ""
    for (const match of from.matchAll(PLACE)) {
      made += spaced(from.slice(at, match.index)) + fieldSource(match[1])
      at = match.index + match[0].length
    }
    return made + spaced(from.slice(at))
  }
  const spaced = (text) => `${/^\s/.test(text) ? "\\s*" : ""}${pattern(text)}${/\S\s+$/.test(text) ? "\\s*" : ""}`
  const fieldSource = (name) => {
    const field = fields[name]
    if (!field) return ""
    if (field.type === "ticks") {
      const between = field.join ? `(?:${spaced(field.join)})?` : ""
      const [before = "", after = ""] = (field.several || "").split("%{ticked}")
      const each = Object.entries(field.options).map(([option, its]) => {
        slots.push({ name, ticked: option })
        return `(${spaced(its)})?`
      })
      return `(?:${spaced(before)})?${each.join(between)}(?:${spaced(after)})?`
    }
    if (field.options) {
      return `(?:${Object.entries(field.options).map(([option, its]) => {
        slots.push({ name, option })
        return `(${source(its)})`
      }).join("|")})`
    }
    slots.push({ name, number: field.type === "number" })
    const value = field.type === "number" ? "(\\d+)" : `([^"'<>%]+?)`
    const [before, after = ""] = (field.code || "%{value}").split("%{value}")
    return field.blank ? `(?:${spaced(before)}${value}${spaced(after)})?` : `${spaced(before)}${value}${spaced(after)}`
  }
  const whole = new RegExp(`^${source(code)}$`)

  const read = (given) => {
    const found = given.match(whole)
    if (!found) return null
    const values = structured(start)
    for (const name of names) if (fields[name].type === "ticks") values[name] = []
    for (const [index, { name, ticked, option, number }] of slots.entries()) {
      const text = found[index + 1]
      if (ticked) {
        if (text && !values[name].includes(ticked)) values[name].push(ticked)
      } else if (fields[name].blank && !option && text === undefined) values[name] = ""
      else if (text !== undefined) values[name] = option ?? (number ? Number(text) : text)
    }
    // One of a list has to be in it, but a record since deleted, by its
    // number, is still the form's, so it can be changed for another.
    return [...used(values)].every((name) => !fields[name].list || values[name] === "" || /^\d+$/.test(values[name]) || inList(name, values[name])) ? values : null
  }

  const inList = (name, value) => listOf(name).find(([one]) => String(one) === String(value))

  // The first thing still to be chosen, by its label.
  const missing = (values) => {
    const shown = used(values), name = names.find((one) => {
      if (!shown.has(one)) return false
      const { type, blank, required } = fields[one]
      return type === "ticks" ? required && !values[one].length : type === "number" ? !(values[one] > 0) : !blank && !values[one] && values[one] !== 0 && !fields[one].options
    })
    return name ? { label: labels[name]?.label || name } : false
  }

  const together = (all) => all.length < 2 ? all.join("") : filled(joined.and || "%{first}, %{last}", { first: all.slice(0, -1).join(", "), last: all.at(-1) })
  const phrase = (name, values) => {
    const field = fields[name], value = values[name], { said = {}, options = {}, blank = "" } = labels[name] || {}
    const say = (one) => expand(said[one] ?? options[one] ?? one, values)
    if (field.type === "ticks") return together(Object.keys(field.options).filter((one) => value.includes(one)).map(say))
    if (field.options) return say(value)
    if (field.type === "number") return String(value)
    if (value === "") return said.blank ?? blank
    const label = inList(name, value)?.[1]
    return label ? filled(said.value || "%{value}", { value: label }) : filled(joined.gone || "%{value}", { value })
  }
  const expand = (text, values) => text.replace(PLACE, (_all, name) => fields[name] ? phrase(name, values) : "")

  return {
    start, write: (values) => write(values), read, missing, used, here: here ? () => true : undefined,
    block: (values) => block || isBlock(write(values)),
    say: (values) => expand(words.said || "", values),
    warns: (values) => Boolean(words.warning) && (!warn || Object.entries(warn).some(([name, those]) => those.some((one) => [values[name]].flat().includes(one)))),
    extension: { fields, listOf, labels, note: words.note, warning: words.warning }
  }
}

const structured = (values) => JSON.parse(JSON.stringify(values))
