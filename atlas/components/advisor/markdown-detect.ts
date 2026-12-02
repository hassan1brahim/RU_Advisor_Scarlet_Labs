import type { RecommendedCourse } from "./shared"

const COURSE_CODE_RE = /\b(\d{2,3}):(\d{3})\b/

/** Minimal hast node shape (react-markdown passes the parsed node to overrides). */
export interface HastNode {
  tagName?: string
  value?: string
  children?: HastNode[]
}

function nodeText(n: HastNode): string {
  if (typeof n.value === "string") return n.value
  return (n.children ?? []).map(nodeText).join("")
}

/** Flatten a table node into rows of cell text (header row included). */
function tableRows(node: HastNode): string[][] {
  const rows: string[][] = []
  const walk = (n: HastNode) => {
    if (n.tagName === "tr") {
      rows.push((n.children ?? []).filter((c) => c.tagName === "th" || c.tagName === "td").map(nodeText))
      return
    }
    ;(n.children ?? []).forEach(walk)
  }
  walk(node)
  return rows
}

/**
 * If the table's rows are keyed by course codes, return those codes (in order);
 * otherwise null (render as a normal table). A column qualifies when at least
 * half its body cells contain a course code.
 */
export function courseCodesFromTable(node: HastNode): RecommendedCourse[] | null {
  const rows = tableRows(node)
  if (rows.length < 2) return null
  const body = rows.slice(1)
  const cols = Math.max(...rows.map((r) => r.length))
  for (let c = 0; c < cols; c++) {
    const hits = body.filter((r) => COURSE_CODE_RE.test(r[c] ?? "")).length
    if (hits < Math.ceil(body.length / 2)) continue
    const seen = new Set<string>()
    const codes: RecommendedCourse[] = []
    for (const r of body) {
      const m = (r[c] ?? "").match(COURSE_CODE_RE)
      if (!m) continue
      const key = `${m[1]}:${m[2]}`
      if (seen.has(key)) continue
      seen.add(key)
      codes.push({ subject: m[1], number: m[2] })
    }
    return codes.length ? codes : null
  }
  return null
}

/** Split a markdown table row "| a | b |" into trimmed cell strings. */
function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim())
}

/**
 * The set of "subject:number" codes that AdvisorMarkdown will render as inline
 * course cards (i.e. live in a course table), found by scanning the raw markdown.
 * The bubble uses this to keep the below-message "Recommended courses" board from
 * duplicating courses already shown inline as cards. Mirrors courseCodesFromTable
 * but at the source-string level (the board renders next to the markdown, not
 * inside it, so it can't read the parsed nodes).
 */
export function courseCodesInMarkdownTables(md: string): Set<string> {
  const out = new Set<string>()
  let block: string[] = []
  const flush = () => {
    // A GFM table is a header row, a `|---|---|` separator, then body rows.
    if (block.length >= 3 && /^\s*\|?[\s:]*-{2,}/.test(block[1] ?? "")) {
      const rows = block.slice(2).map(splitRow)
      const cols = rows.reduce((m, r) => Math.max(m, r.length), 0)
      for (let c = 0; c < cols; c++) {
        const hits = rows.filter((r) => COURSE_CODE_RE.test(r[c] ?? "")).length
        if (rows.length && hits >= Math.ceil(rows.length / 2)) {
          for (const r of rows) {
            const m = (r[c] ?? "").match(COURSE_CODE_RE)
            if (m) out.add(`${m[1]}:${m[2]}`)
          }
          break
        }
      }
    }
    block = []
  }

  for (const line of md.split(/\r?\n/)) {
    if (line.includes("|")) block.push(line)
    else flush()
  }
  flush()
  return out
}
