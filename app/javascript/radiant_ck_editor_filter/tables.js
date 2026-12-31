// Tables' HTML, going in to CKEditor and coming out. It keeps a column's
// width only as a share of the table's, and makes one up for a column that
// has none. It also gives every table a class, "table", so a table that had
// that class already has it under another name in the editor.
const OWN = "table", KEPT = "site-table", CKEDITORS = [OWN, "ck-table-resized"]
const TABLE_CLASS = /(<table\b[^>]*?)(\sclass\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi

const classes = (html, change) => html.replace(TABLE_CLASS, (_all, start, name, double, single) => {
  const names = change((double ?? single).split(/\s+/).filter(Boolean))
  return names.length ? `${start}${name}"${names.join(" ")}"` : start
})
const COLUMNS = /(<table\b[^>]*>)((?:\s*<caption\b[^>]*>[\s\S]*?<\/caption>)?\s*)(<colgroup\b[^>]*>)([\s\S]*?)<\/colgroup>/gi

const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i"))?.slice(1).find((one) => one !== undefined)
const styleWidth = (tag) => attribute(tag, "style")?.match(/(?:^|;)\s*width\s*:\s*([^;!]+)/i)?.[1].trim()
const widthOf = (tag) => {
  const width = styleWidth(tag) || attribute(tag, "width")?.trim()
  const [, number, unit] = width?.match(/^(\d*\.?\d+)\s*(px|%|)$/i) || []
  return Number(number) > 0 ? { size: Number(number), unit: unit === "%" ? "%" : "px" } : null
}

function withWidth(tag, width) {
  const style = (attribute(tag, "style") || "").split(";").map((one) => one.trim()).filter((one) => one && !/^width\s*:/i.test(one))
  const rest = tag.replace(/\s(?:style|width)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+)/gi, "").replace(/\s*\/?>$/, "")
  return `${rest} style="${[...style, `width:${width}`].join(";").replace(/"/g, "'")}">`
}

// Widths in pixels become shares, and the table is as wide as they were
// together. Columns with no widths, which change nothing, are left out.
export function tablesIn(html) {
  const named = classes(html, (names) => names.map((name) => name === OWN ? KEPT : name))
  return named.replace(COLUMNS, (all, table, between, group, inside) => {
    const columns = inside.match(/<col\b[^>]*>/gi) || []
    const widths = columns.map(widthOf)
    if (!widths.some(Boolean)) return table + between
    if (!widths.every((one) => one?.unit === "px")) return all
    const spans = columns.map((column) => Number(attribute(column, "span")) || 1)
    const total = widths.reduce((sum, { size }, at) => sum + size * spans[at], 0)
    const shares = columns.map((column, at) => withWidth(column, `${Number((widths[at].size / total * 100).toFixed(2))}%`))
    const whole = styleWidth(table) || attribute(table, "width") ? table : withWidth(table, `${total}px`)
    return `${whole}${between}${group}${shares.join("")}</colgroup>`
  })
}

// Without CKEditor's classes. A caption comes before the columns, and one with no words isn't kept.
export function tablesOut(html) {
  return classes(html, (names) => names.filter((name) => !CKEDITORS.includes(name)).map((name) => name === KEPT ? OWN : name))
    .replace(/<caption\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/caption>/gi, "")
    .replace(/(<colgroup\b[^>]*>(?:(?!<\/colgroup>)[\s\S])*<\/colgroup>)(<caption\b[^>]*>[\s\S]*?<\/caption>)/gi, "$2$1")
}
