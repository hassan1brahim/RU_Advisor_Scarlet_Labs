// Client port of server/src/lib/prereqs.ts (itself a port of data/lib/prereqs.py).
// Kept in sync so the Courses-tab "Prereqs met" chip — computed here, live from
// the student's transcript — agrees with the server's own prereq clearance.
//
// Why compute it on the client at all: the server annotates each course with a
// user-specific `prereqs_met`, but the courses list is persisted cross-session
// (IndexedDB), so that value can lag the transcript. The prerequisite *string*
// is static, and the completed-courses list is always fresh, so deriving the
// chip here can never go stale relative to what the student has actually taken.

import type { CampusCode } from "./campus"
import { campusForOfferingUnit } from "./offering-units"

const COURSE_CODE_RE = /\b\d{2}:\d{3}:\d{3}\b/g
// "Any Course EQUAL or GREATER Than: (01:640:112 ...)": 640:112 or any higher-numbered 640 course.
const OR_HIGHER_RE = /EQUAL\s+or\s+GREATER/i
const HTML_TAG_RE = /<[^>]+>/g

function stripHtml(text: string): string {
  return text.replace(HTML_TAG_RE, " ")
}
// `normalize()` used to sit here, rewriting every offering unit to `01:`
// before `toShort` discarded it anyway. It never changed an output, it only
// made the collapse look deliberate. Removed with the campus-aware matching
// below, which needs the real unit.
function toShort(code: string): string {
  const parts = code.split(":")
  return parts.length === 3 ? `${parts[1]}:${parts[2]}` : code
}

/**
 * One course reference from a prereq string, with the offering unit KEPT.
 * `parsePrereqGroups` drops it because everything keys on subject:number, but
 * MATCHING needs it: 01:198:335 and 21:198:335 are different courses.
 */
export interface PrereqRef {
  short: string
  unit: string | null
  /** From an "EQUAL or GREATER" clause: any same-subject course numbered at least this high counts. */
  orHigher?: boolean
}

/** The same AND/OR structure, with each code's offering unit preserved. */
export function parsePrereqRefs(prereqHtml: string | null | undefined): PrereqRef[][][] {
  if (!prereqHtml) return []
  const alternatives = prereqHtml.split(/<em>\s*OR\s*<\/em>/i)
  const result: PrereqRef[][][] = []
  for (const alt of alternatives) {
    // WebReg also joins top-level groups with <em>AND</em> (#804).
    const clean = stripHtml(alt.replace(/<em>\s*AND\s*<\/em>/gi, " and ")).trim()
    if (!clean) continue
    const components = clean.split(/\s+and\s+/)
    const andGroup: PrereqRef[][] = []
    for (const comp of components) {
      const found = comp.match(COURSE_CODE_RE) ?? []
      const orHigher = OR_HIGHER_RE.test(comp)
      const seen = new Set<string>()
      const refs: PrereqRef[] = []
      for (const code of found) {
        if (seen.has(code)) continue
        seen.add(code)
        const parts = code.split(":")
        refs.push({ short: toShort(code), unit: parts.length === 3 ? parts[0] : null, ...(orHigher ? { orHigher } : {}) })
      }
      if (refs.length) andGroup.push(refs)
    }
    if (andGroup.length) result.push(andGroup)
  }
  return result
}

/** Parse WebReg preReqNotes into AND/OR structure: OR[ AND[ OR-codes ] ]. */
export function parsePrereqGroups(prereqHtml: string | null | undefined): string[][][] {
  return parsePrereqRefs(prereqHtml).map((alt) =>
    alt.map((comp) => [...new Set(comp.map((r) => r.short))]),
  )
}

/**
 * True if `completedSet` satisfies the prereq string — at least one
 * OR-alternative has ALL its AND-components covered. Returns null when the
 * course has no parseable prerequisites (so the UI shows no chip).
 */
const CAMPUS_KNOWN_PREFIX = "\u0000known:"
const CAMPUS_AT_PREFIX = "\u0000at:"

// Rutgers–New Brunswick's Spring/Fall 2027 introductory-CS transition. CS 120
// is intentionally absent: it is preparation for 121, not a replacement for a
// major course. Keep this list in parity with server/src/lib/course-equivalencies.ts.
const OFFICIAL_COURSE_EQUIVALENCE_GROUPS = [
  ["198:111", "198:121"],
  ["198:112", "198:122"],
] as const

function equivalentCourseCodes(code: string): readonly string[] {
  return OFFICIAL_COURSE_EQUIVALENCE_GROUPS.find((group) =>
    group.some((candidate) => candidate === code),
  ) ?? [code]
}

/**
 * Whether one prereq reference is satisfied. The campus check can only ever
 * turn a match OFF, and only when BOTH sides are known: telling a student they
 * have not met a prerequisite they have met silently removes a course from
 * their plan, while the reverse is caught at registration.
 */
function refSatisfied(ref: PrereqRef, completedSet: Set<string>): boolean {
  if (ref.orHigher) {
    const [subject, number] = ref.short.split(":")
    return [...completedSet].some((code) => {
      const [s, n] = code.split(":")
      return s === subject && Number(n) >= Number(number) && refSatisfied({ short: code, unit: ref.unit }, completedSet)
    })
  }
  if (!completedSet.has(ref.short)) return false
  const requiredCampus = campusForOfferingUnit(ref.unit)
  if (!requiredCampus) return true
  if (!completedSet.has(`${CAMPUS_KNOWN_PREFIX}${ref.short}`)) return true
  return completedSet.has(`${CAMPUS_AT_PREFIX}${requiredCampus}:${ref.short}`)
}

export function prereqsMet(
  prereqStr: string | null | undefined,
  completedSet: Set<string>,
): boolean | null {
  if (!prereqStr?.trim()) return null
  const groups = parsePrereqRefs(prereqStr)
  if (groups.length === 0) return null
  return groups.some((andGroup) =>
    andGroup.every((comp) => comp.some((r) => refSatisfied(r, completedSet))),
  )
}

// A D earns degree credit but does NOT clear a prerequisite; F/W/NC/U don't
// either. Unknown/absent grade and In-Progress count (mirrors the server).
const FAILS_PREREQ_RE = /^(D[+-]?|F|W|NC|U)$/

export function gradeMeetsPrereq(grade: string | null | undefined): boolean {
  if (grade == null) return true
  const g = grade.trim().toUpperCase()
  if (!g) return true
  return !FAILS_PREREQ_RE.test(g)
}

/**
 * The subset of completed courses that counts toward prerequisites: a passing
 * grade (gradeMeetsPrereq) AND not flipped off by the student
 * (counts_toward_audit !== false). Mirrors the server's prereqCreditSet.
 */
export function prereqCreditSet(
  rows: {
    subject: string
    number: string
    grade: string | null
    counts_toward_audit?: boolean | null
    provenance?: string | null
    assumption_expires_at?: string | null
    /** Offering unit from the transcript, when the row carries one. */
    offering_unit?: string | null
  }[],
): Set<string> {
  const set = new Set<string>()
  for (const r of rows) {
    const expires = r.assumption_expires_at
      ? Date.parse(r.assumption_expires_at)
      : Number.NaN
    const assumed =
      r.provenance === "assumed" && Number.isFinite(expires) && expires > Date.now()
    if ((!assumed && r.counts_toward_audit === false) || !gradeMeetsPrereq(r.grade)) continue
    const short = `${r.subject}:${r.number}`
    const campus: CampusCode | null = campusForOfferingUnit(r.offering_unit)
    const codes = campus == null || campus === "NB"
      ? equivalentCourseCodes(short)
      : [short]
    // The plain code goes in unconditionally: callers read this set with
    // `.has("198:111")`, and some add their own codes to it.
    for (const code of codes) set.add(code)
    // Campus markers are additive. A row with no resolvable unit contributes
    // none, leaving matching exactly as permissive as it was before.
    if (campus) {
      for (const code of codes) {
        set.add(`${CAMPUS_KNOWN_PREFIX}${code}`)
        set.add(`${CAMPUS_AT_PREFIX}${campus}:${code}`)
      }
    }
  }
  return set
}

/**
 * Map each course code in a prereq string to its inline name. WebReg embeds the
 * name after each code ("01:198:112 DATA STRUCTURES or ..."); the name runs to
 * the next code, connector, or paren. Used to label codes the current term's
 * catalog doesn't carry (a prereq offered only in other terms).
 */
export function parsePrereqTitles(prereqHtml: string | null | undefined): Record<string, string> {
  if (!prereqHtml) return {}
  const clean = stripHtml(prereqHtml).replace(/\s+/g, " ")
  const titles: Record<string, string> = {}
  const re = /(\d{2}:\d{3}:\d{3})\s+([^()]+?)(?=\s+\d{2}:\d{3}:\d{3}|\s+or\s|\s+and\s|\s*[()]|\s*$)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(clean)) !== null) {
    const code = toShort(m[1])
    const name = m[2].trim()
    if (name && !(code in titles)) titles[code] = name
  }
  return titles
}
