// What's round a part of the text, as it's saved: the containers a Radius tag
// or box is in, for the code box, and where the cursor is in the whole page's
// code, for the Source view (source_plugin.js).

// Stands for a part of the text while the code round it is written.
export const MARK = "<r:the_place_in_the_code />"

// What a tag or box is in, from the inside out, as ranges that can be put back
// whole. Each is its own if there's nothing else in it. A list is taken whole,
// as an item of one can't be put back by itself.
export function surroundings(model, element) {
  const listed = (one) => one?.is("element") && one.hasAttribute("listItemId")
  // CKEditor's paragraph for words straight in a table's cell isn't saved.
  const unsaved = (one) => one.is("element", "paragraph") && one.parent.is("element", "tableCell") && one.parent.childCount === 1 && ![...one.getAttributes()].length
  const levels = []
  let own = true
  for (let one = element; ; one = one.parent) {
    if (one !== element && !listed(one) && !unsaved(one) && model.schema.checkChild(one.parent, "paragraph")) levels.push({ range: model.createRangeOn(one), own })
    if (listed(one)) {
      let first = one, last = one
      while (listed(first.previousSibling)) first = first.previousSibling
      while (listed(last.nextSibling)) last = last.nextSibling
      own = false
      levels.push({ range: model.createRange(model.createPositionBefore(first), model.createPositionAfter(last)), own })
    }
    const { parent } = one
    if (!parent?.parent) return levels
    own &&= parent.childCount === 1 && !model.schema.isLimit(parent)
  }
}

// The code of outer, a range of whole blocks, with text in place of inner, a
// range in it, and where in the code that starts.
export function codeRound({ model, data }, outer, inner, text) {
  let html = ""
  model.change((writer) => {
    const copy = writer.createDocumentFragment()
    for (const one of outer.getItems({ shallow: true })) writer.append(writer.cloneElement(one), copy)
    const depth = outer.start.path.length - 1
    const at = ({ path }) => writer.createPositionFromPath(copy, [path[depth] - outer.start.offset, ...path.slice(depth + 1)])
    const only = inner.getContainedElement()
    const attribute = { radiusTag: "tag", radiusBox: "html" }[only?.name]
    // In bold words, or a link, it has to be the same, or it would end them.
    const look = Object.fromEntries(inner.start.textNode?.getAttributes() || [])
    const stand = attribute ? writer.cloneElement(only)
      : model.schema.checkChild(inner.start.parent, "$text") ? writer.createElement("radiusTag", { ...look, tag: MARK })
        : writer.createElement("radiusBox", { html: MARK })
    if (attribute) writer.setAttribute(attribute, MARK, stand)
    const start = at(inner.start)
    if (!inner.isCollapsed) writer.remove(writer.createRange(start, at(inner.end)))
    writer.insert(stand, start)
    html = data.stringify(copy)
  })
  return { at: html.indexOf(MARK), html: html.replace(MARK, () => text) }
}

// The same place in code that's spaced differently, as the Source view's is. A
// place after a space or a tag is at what comes next.
export function samePlace(before, code) {
  let left = before.replace(/\s/g, "").length
  if (!left) return 0
  let at = 0
  while (at < code.length && left) if (/\S/.test(code[at++])) left--
  return /[\s>]$/.test(before) ? at + code.slice(at).match(/^\s*/)[0].length : at
}

// Code with the mark at a place in it, or before the tag that place is in.
export function marked(code, at) {
  const inTag = code.slice(0, at).match(/<(?:!--(?:(?!-->)[^])*|\/?(?:[a-z](?:"[^"]*"|'[^']*'|[^"'>])*(?:"[^"]*|'[^']*)?)?)$/i)
  const place = inTag ? inTag.index : at
  return code.slice(0, place) + MARK + code.slice(place)
}
