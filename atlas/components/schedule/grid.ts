// Pure calendar engine shared by the Schedule tab (ScheduleView) and the Social
// tab (SocialCalendar): day constants, time math, section hydration, conflict
// detection, and per-day column packing. No React — just data shaping — so both
// renderers build on the exact same layout logic.

import { formatCourseTitle } from "@/atlas/lib/course-format"
import {
  DAY_ORDER,
  mins,
  normalizeDay,
} from "@/atlas/lib/meeting-format"
import type { Course, Term } from "@/atlas/lib/types"

export { DAY_FULL, DAY_ORDER, fmtTime, mins,  } from "@/atlas/lib/meeting-format"

interface ScheduleInput {
  sections: { subject: string; number: string; index: number }[]
  year: string
  term: Term
  campus: string
}

export interface Meeting {
  day: string
  start: number
  end: number
  /** "Building room" when the catalog has it, else null. */
  loc: string | null
  /** Campus label (e.g. "Livingston"), else null. */
  campus: string | null
  /** The parts `loc` was joined from. Kept separately because `classroomUrl`
   * needs the hyphenated `TIL-232` slug, which cannot be recovered from `loc`
   * once the building and room are joined with a space. */
  building?: string | null
  room?: string | null
}

export interface SchedSection {
  code: string
  title: string
  credits: string | null
  index: number
  section: string | null
  isOpen: boolean
  meetings: Meeting[]
  async: boolean
  /** Instructor + RateMyProfessors rating, surfaced in the calendar hover tooltip. */
  instructor?: string | null
  rating?: number | null
  numRatings?: number | null
  coreCodes?: string[]
}

// Deterministic per-subject color. Still used where campus isn't the point
// (e.g. a single-course preview).
const PALETTE = [
  { bg: "#CFE6F5", bar: "#4A90C2", text: "#2C5E7E" },
  { bg: "#FAD9B0", bar: "#E0913C", text: "#8A551B" },
  { bg: "#CDEBC8", bar: "#5FB257", text: "#3C7A39" },
  { bg: "#F5D3E2", bar: "#C76B96", text: "#8A436A" },
  { bg: "#E1D2F0", bar: "#9168C0", text: "#5E4490" },
  { bg: "#FBF0B5", bar: "#C9A82E", text: "#7E6614" },
  { bg: "#FAD4D4", bar: "#D9534F", text: "#8E3B38" },
  { bg: "#E7EAC4", bar: "#A6AE55", text: "#646A2E" },
]

export function subjectColor(code: string): { bg: string; bar: string; text: string } {
  let h = 0
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

function meetingLoc(m: { building?: string | null; room?: string | null }): string | null {
  const parts = [m.building, m.room].filter((p): p is string => !!p && p.trim().length > 0)
  return parts.length ? parts.join(" ") : null
}

/** Match each input entry to its hydrated course/section (by index) for the
 * real meeting times. Pure: the caller supplies the hydrated courses. */
export function hydrateSections(
  input: ScheduleInput,
  courses: Course[],
): SchedSection[] {
  return input.sections.flatMap((want) => {
    const course = courses.find((c) => c.subject === want.subject && c.number === want.number)
    if (!course) return []
    const sec = course.sections.find((s) => s.index_number === want.index)
    if (!sec) return []
    const meetings: Meeting[] = (sec.meeting_times ?? [])
      .map((m) => ({
        day: normalizeDay(m.day) ?? "",
        start: m.start,
        end: m.end,
        loc: meetingLoc(m),
        campus: m.campus ?? null,
        building: m.building ?? null,
        room: m.room ?? null,
      }))
      .filter((m) => m.day && m.start != null && m.end != null && m.end > m.start)
    return [{
      code: `${course.subject}:${course.number}`,
      // Formatted once here: calendar blocks, meeting cards and the social
      // overlay all render this same string.
      title: formatCourseTitle(course.expanded_title || course.title),
      credits: course.credits,
      index: want.index,
      section: sec.section_number,
      isOpen: sec.is_open,
      meetings,
      async: meetings.length === 0,
      instructor: sec.instructor,
      rating: sec.rating,
      numRatings: sec.num_ratings,
      coreCodes: course.core_codes ?? [],
    }]
  })
}

/** The distinct (subject, number) pairs to hydrate for a set of sections. */
export function uniqueCodes(
  sections: { subject: string; number: string }[],
): { subject: string; number: string }[] {
  const seen = new Set<string>()
  const out: { subject: string; number: string }[] = []
  for (const s of sections) {
    const key = `${s.subject}:${s.number}`
    if (!seen.has(key)) { seen.add(key); out.push({ subject: s.subject, number: s.number }) }
  }
  return out
}

/**
 * Total credits for a set of sections, counted ONCE per course.
 *
 * A calendar holds sections, and one course routinely contributes two of them
 * (a lecture index and its recitation index) — each carrying the course's full
 * credit value. Summing the raw list therefore double-counts every
 * lecture+recitation pair, which is how the Schedule tab came to disagree with
 * the Courses preview footer about the same schedule.
 *
 * Counting sections is still fine wherever the label says "sections".
 */
export function totalCourseCredits(sections: Pick<SchedSection, 'code' | 'credits'>[]): number {
  const byCourse = new Map<string, string | null>()
  for (const s of sections) if (!byCourse.has(s.code)) byCourse.set(s.code, s.credits)
  let total = 0
  for (const credits of byCourse.values()) total += Number.parseFloat(credits ?? '0') || 0
  return total
}

/** Indexes of sections that overlap another section in time (same day). */
export function conflictSet(sections: SchedSection[]): Set<number> {
  const segs: { day: string; a: number; b: number; idx: number }[] = []
  for (const s of sections) for (const m of s.meetings) segs.push({ day: m.day, a: mins(m.start), b: mins(m.end), idx: s.index })
  const out = new Set<number>()
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const x = segs[i], y = segs[j]
    if (x.day === y.day && x.a < y.b && y.a < x.b) { out.add(x.idx); out.add(y.idx) }
  }
  return out
}

const NB_CAMPUSES = new Set(["Busch", "College Avenue", "Douglas/Cook", "Downtown NB", "Livingston"])

/** The registrar's rule, verbatim: "WebReg will require 40 minutes of travel
 * time between classes on different campuses (exceptions are College
 * Ave/Downtown NB and Busch/Livingston)."
 * https://nbregistrar.rutgers.edu/undergrad/s22prereg.htm
 *
 * ⚠️ Mirrors server/src/lib/meeting-conflicts.ts. Two copies of one rule will
 * eventually disagree and the student hits whichever path they happened to
 * use, so change both or neither. Pinned by grid.test.ts. */
const MIN_INTER_CAMPUS_GAP_MINUTES = 40
const SHORT_HOP_GAP_MINUTES = 30
const SHORT_HOP_PAIRS = new Set(["Busch|Livingston", "College Avenue|Downtown NB"])

/** Minimum same-day gap WebReg requires between two different NB campuses.
 * Order-independent: keyed on the sorted pair. */
function minInterCampusGapMinutes(campusA: string, campusB: string): number {
  return SHORT_HOP_PAIRS.has([campusA, campusB].sort().join("|"))
    ? SHORT_HOP_GAP_MINUTES
    : MIN_INTER_CAMPUS_GAP_MINUTES
}

export interface InterCampusGapWarning {
  day: string
  aTitle: string
  bTitle: string
  gapMin: number
  campusA: string
  campusB: string
  /** What WebReg requires for THIS pair (30 or 40). Carried on the warning so
   * the message can state the real number instead of a blanket 40. */
  requiredMin: number
}

/** Tight, non-overlapping connections between different New Brunswick campuses.
 * Imported and manually edited schedules can bypass the planner's commute rule,
 * so the calendar surfaces these as informational warnings. */
export function interCampusGapWarnings(sections: SchedSection[]): InterCampusGapWarning[] {
  const meetings = sections.flatMap((s) => s.meetings.map((m) => ({ s, m })))
  const warnings: InterCampusGapWarning[] = []

  for (let i = 0; i < meetings.length; i++) {
    for (let j = i + 1; j < meetings.length; j++) {
      let earlier = meetings[i], later = meetings[j]
      if (earlier.m.day !== later.m.day) continue
      if (mins(earlier.m.start) > mins(later.m.start)) [earlier, later] = [later, earlier]

      const campusA = earlier.m.campus?.trim()
      const campusB = later.m.campus?.trim()
      if (!campusA || !campusB || campusA === campusB) continue
      if (!NB_CAMPUSES.has(campusA) || !NB_CAMPUSES.has(campusB)) continue

      const gapMin = mins(later.m.start) - mins(earlier.m.end)
      const requiredMin = minInterCampusGapMinutes(campusA, campusB)
      if (gapMin >= 0 && gapMin < requiredMin) {
        warnings.push({
          day: earlier.m.day,
          aTitle: earlier.s.title,
          bTitle: later.s.title,
          gapMin,
          campusA,
          campusB,
          requiredMin,
        })
      }
    }
  }

  return warnings.sort((a, b) => DAY_ORDER.indexOf(a.day as typeof DAY_ORDER[number]) - DAY_ORDER.indexOf(b.day as typeof DAY_ORDER[number]))
}

export interface PlacedMeeting<S> {
  s: S
  a: number
  b: number
  start: number
  end: number
  loc: string | null
  campus: string | null
  building?: string | null
  room?: string | null
  col: number
  /** Column count for this block's whole overlap CLUSTER, not just its direct
   * neighbours. Renderers must divide by this, never by a locally recomputed
   * count — see packDay. */
  ncol: number
  /** How many columns this block may span, having expanded rightward into
   * columns nothing conflicts with. `left = col/ncol`, `width = span/ncol`. */
  span: number
}

// ── Meeting layout ──────────────────────────────────────────────────────────

/** Collect a day's meetings across the given sections and assign side-by-side
 * columns so overlapping blocks render next to each other (greedy interval
 * coloring), then size each block against its whole overlap CLUSTER.
 *
 * ⚠️ The cluster step is the load-bearing part. Both grids used to recompute a
 * per-block column count from that block's DIRECT overlaps only:
 *
 *     const ncol = Math.max(...placed.filter(o => o.a < m.b && m.a < o.b)
 *                                    .map(o => o.col + 1), m.col + 1)
 *
 * while still positioning at `col * (100 / ncol)`. That mixes a LOCAL width
 * with a GLOBAL column index, so two blocks in one transitive cluster could get
 * different widths and their offsets stopped lining up. A real Social-tab case:
 * a 3:50-5:10 class (col 0, 2 direct neighbours -> 50% wide, spanning 0-50%)
 * beside a 5:00-9:00 busy block (col 1, 3 direct neighbours -> 33.3% wide at
 * left 33.3%). They overlap 5:00-5:10, so 16.7% of the day column got painted
 * twice and one block was drawn on top of the other. A long block is what
 * triggers it, because it bridges groups that never meet each other.
 *
 * Sizing against the cluster makes every block in it share one denominator, so
 * offsets always line up. Each block then expands rightward into columns that
 * hold nothing overlapping it, which buys back the width the naive fix loses.
 */
/**
 * The visible hour range for a week: from the hour the first class starts to
 * the hour the last one ends, so a week that begins at 10:20 does not open on
 * two empty hours. `fallback` when there is nothing timed to fit.
 */
export function fitHourRange(
  sections: readonly { meetings: readonly Meeting[] }[],
  fallback = { start: 8, end: 22 },
): { start: number; end: number } {
  const meetings = sections.flatMap((section) => section.meetings).filter((m) => m.end > m.start)
  if (meetings.length === 0) return fallback
  const start = Math.min(...meetings.map((m) => Math.floor(m.start / 100)))
  const end = Math.max(...meetings.map((m) => Math.ceil(m.end / 100)))
  return { start: Math.max(0, start), end: Math.min(24, Math.max(end, start + 1)) }
}

export function packDay<S extends { meetings: Meeting[] }>(
  sections: S[],
  day: string,
): PlacedMeeting<S>[] {
  const ms = sections
    .flatMap((s) => s.meetings.filter((m) => m.day === day).map((m) => ({
      s, a: mins(m.start), b: mins(m.end), start: m.start, end: m.end, loc: m.loc, campus: m.campus,
      building: m.building ?? null, room: m.room ?? null,
    })))
    .sort((x, y) => x.a - y.a)

  const colEnd: number[] = []
  const placed = ms.map((m) => {
    let ci = colEnd.findIndex((e) => e <= m.a)
    if (ci === -1) { ci = colEnd.length; colEnd.push(m.b) } else colEnd[ci] = m.b
    return { ...m, col: ci, ncol: 1, span: 1 }
  })

  // Walk the sorted list and close a cluster whenever a block starts at or
  // after everything before it has ended. Sorting by start is what makes this
  // one pass enough: nothing later can reach back across that boundary.
  let from = 0
  let clusterEnd = -Infinity
  const seal = (lo: number, hi: number) => {
    if (hi <= lo) return
    const group = placed.slice(lo, hi)
    const ncol = Math.max(...group.map((g) => g.col)) + 1
    for (const g of group) {
      // Grow right while the next column holds nothing overlapping this block.
      let span = 1
      while (
        g.col + span < ncol &&
        !group.some((o) => o.col === g.col + span && o.a < g.b && g.a < o.b)
      ) span++
      g.ncol = ncol
      g.span = span
    }
  }
  placed.forEach((m, i) => {
    if (m.a >= clusterEnd) { seal(from, i); from = i; clusterEnd = m.b }
    else clusterEnd = Math.max(clusterEnd, m.b)
  })
  seal(from, placed.length)

  return placed
}
