import type { MeetingTime } from "@/atlas/lib/types"
import { DCS_CLASSROOMS } from "@/atlas/lib/dcs-classrooms"
import { NB_BUILDING_LOCATIONS } from "@/atlas/lib/building-locations"

export const DAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const

export const DAY_FULL: Record<string, string> = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
  Sun: "Sunday",
}

const DAY_SHORT: Record<string, string> = {
  Mon: "M",
  Tue: "T",
  Wed: "W",
  Thu: "Th",
  Fri: "F",
  Sat: "Sa",
  Sun: "Su",
}

export function normalizeDay(raw: string): string | null {
  const s = raw.trim().toUpperCase()
  if (!s) return null
  if (s.startsWith("MO") || s === "M") return "Mon"
  if (s.startsWith("TU") || s === "T") return "Tue"
  if (s.startsWith("WE") || s === "W") return "Wed"
  // Rutgers SOC uses both H and R for Thursday. Accept TH as well.
  if (s.startsWith("TH") || s === "H" || s === "R") return "Thu"
  if (s.startsWith("FR") || s === "F") return "Fri"
  if (s.startsWith("SA") || s === "S") return "Sat"
  if (s.startsWith("SU") || s === "U") return "Sun"
  return null
}

export function mins(military: number): number {
  return Math.floor(military / 100) * 60 + (military % 100)
}

export function fmtTime(military: number): string {
  const h = Math.floor(military / 100)
  const m = military % 100
  const ap = h >= 12 ? "PM" : "AM"
  const h12 = h % 12 || 12
  return `${h12}:${String(m).padStart(2, "0")} ${ap}`
}

/** An on-the-hour gridline label: "10 AM", not "10:00 AM", so it fits the
 *  calendar's narrow time column on one line. */
export function fmtHour(hour: number): string {
  return `${hour % 12 || 12} ${hour >= 12 ? "PM" : "AM"}`
}

/** "10:20" with no AM/PM, for a calendar block too narrow for the full time;
 *  the block's position on the grid already says morning or afternoon. */
/** A bare hour ("8", "12") for a phone's time column; the grid reads top to
 *  bottom through the day, so AM/PM is implied. */
export function fmtHourNumber(hour: number): string {
  return String(hour % 12 || 12)
}

export function fmtClock(military: number): string {
  return `${Math.floor(military / 100) % 12 || 12}:${String(military % 100).padStart(2, "0")}`
}

export function formatMeetingDay(raw: string): string {
  const normalized = normalizeDay(raw)
  return normalized ? DAY_FULL[normalized] : raw
}

/**
 * Meeting campuses Digital Classroom Services does not serve. Matched as
 * substrings because the feed truncates: Newark's NJIT meetings arrive as
 * "New Jersey Institute O", cut mid-word at 22 characters, and would not
 * survive an equality check against any sensible spelling.
 *
 * A deny-list rather than a New Brunswick allow-list on purpose. The room list
 * is already the primary gate and already fails closed, so an allow-list would
 * add a second way to silently lose valid links -- one relabelled campus
 * ("Cook/Douglass" for "Douglas/Cook") would drop 2,305 meetings. This only
 * has to name what must never link. Note "Newark" cannot match "New Brunswick".
 */
const NON_NEW_BRUNSWICK_CAMPUS_RE = /newark|camden|new jersey institute|njit/i

/** "Busch HLL-254" from the parts WebReg stores for one meeting. */
export function formatMeetingLocation(
  meeting: Pick<MeetingTime, "campus" | "building" | "room">,
): string {
  const room = [meeting.building, meeting.room].filter(Boolean).join("-")
  return [meeting.campus, room].filter(Boolean).join(" ")
}

/**
 * Digital Classroom Services' page for this exact room, or null.
 *
 * Replaces a `maps.rutgers.edu/?search=` link that did nothing: that app reads
 * no query parameter at all (its bundle has three static routes and no param
 * handling), so the link opened a blank campus map and the student still had
 * to find the building themselves.
 *
 * This resolves to the ROOM -- what "where is my class" actually means. It is
 * gated on {@link DCS_CLASSROOMS} because the endpoint 404s for anything it
 * does not cover, which is 31.6% of New Brunswick meetings and all of Newark
 * and Camden. Offering it unconditionally would break half of all links.
 *
 * Re-measured over the full Fall 2026 catalog (14,438 meetings that carry a
 * room): New Brunswick is 68.5% covered, which confirms the 68.4% recorded
 * when this shipped. Across ALL campuses only 50.1% link, because the 3,878
 * Newark and Camden meetings can never qualify. The New Brunswick number is
 * the one that describes the gate; the all-campus number is the one that
 * describes a student's odds of getting a link, so both are recorded here.
 * Whole New Brunswick buildings are unpublished rather than partly covered --
 * BRR (511 meetings), CSB (242), PAB (97) -- so the gap is a missing source,
 * not a stale list. Verified live: HLL-248 404s, HLL-114 and TIL-232 200.
 *
 * Campus is checked FIRST and independently of the room list. Today the two
 * agree -- all 310 distinct Newark and Camden rooms across every synced term
 * were intersected with the 306 published DCS rooms and share nothing -- but
 * that is a fact about current data, not a guarantee. Building codes are only
 * unique within a campus, so one future term reusing a New Brunswick code
 * would otherwise send a Newark student to a New Brunswick classroom page,
 * which is worse than no link at all.
 */
export function classroomUrl(
  meeting: Pick<MeetingTime, "campus" | "building" | "room">,
): string | null {
  if (meeting.campus && NON_NEW_BRUNSWICK_CAMPUS_RE.test(meeting.campus)) return null
  const building = meeting.building?.trim().toUpperCase()
  const room = meeting.room?.trim().toUpperCase()
  if (!building || !room) return null
  const slug = `${building}-${room}`
  if (!DCS_CLASSROOMS.has(slug)) return null
  return `https://webapps.rutgers.edu/dcs/classrooms/${encodeURIComponent(slug)}`
}

export interface BuildingMapLink {
  url: string
  /** Official building name, so the UI can say WHERE the pin goes. */
  name: string
}

/**
 * A map pin on the building this meeting is in, or null.
 *
 * The weaker half of "where is my class", and deliberately second in line:
 * {@link classroomUrl} resolves the ROOM and should always win. This is only
 * worth offering when DCS has no page, which is 49.9% of Fall 2026 meetings
 * that carry a room.
 *
 * Unlike the `maps.rutgers.edu/?search=` link #506 shipped, this cannot resolve
 * to nothing: that app read no query parameter at all and opened a blank campus
 * map, whereas a `query=<lat>,<lng>` search lands on the exact point. The pin is
 * a real answer, just a less precise one than a room page, so a caller must
 * label it as the BUILDING rather than pass it off as the room.
 *
 * Campus is checked first and independently of the table, for the same reason
 * {@link classroomUrl} does it: {@link NB_BUILDING_LOCATIONS} is keyed by codes
 * that are unique only within New Brunswick, so a Newark meeting looked up here
 * would resolve to a New Brunswick building in another city.
 */
export function buildingMapLink(
  meeting: Pick<MeetingTime, "campus" | "building">,
): BuildingMapLink | null {
  if (meeting.campus && NON_NEW_BRUNSWICK_CAMPUS_RE.test(meeting.campus)) return null
  const building = meeting.building?.trim().toUpperCase()
  if (!building) return null
  const found = NB_BUILDING_LOCATIONS[building]
  if (!found) return null
  return {
    url: `https://www.google.com/maps/search/?api=1&query=${found.lat},${found.lng}`,
    name: found.name,
  }
}

/**
 * What a location string should link to, or null for plain text.
 *
 * The precedence lives here rather than at each call site so the three
 * surfaces that render a location -- the Courses tab, the calendar hover card
 * and Home's next-class card -- cannot drift apart on it.
 *
 * A room page always beats a building pin. They answer different questions
 * ("which room" vs "which building"), so `kind` is returned rather than just a
 * URL: a caller must be able to say which one it is offering instead of
 * quietly passing a pin off as the room.
 */
export type LocationLink =
  | { kind: "room"; url: string }
  | { kind: "building"; url: string; name: string }

export function locationLink(
  meeting: Pick<MeetingTime, "campus" | "building" | "room">,
): LocationLink | null {
  const room = classroomUrl(meeting)
  if (room) return { kind: "room", url: room }
  const building = buildingMapLink(meeting)
  if (building) return { kind: "building", url: building.url, name: building.name }
  return null
}

/**
 * Compact section schedule for search and watching rows.
 *
 * Meetings with the same time and campus are grouped into a Rutgers-style
 * ordered day label: "T/Th 8:30 AM – 9:50 AM · Livingston".
 */
export function formatMeetingLine(meetings: MeetingTime[] | null | undefined): string {
  if (!meetings?.length) return ""

  const groups = new Map<string, {
    days: string[]
    start: number
    end: number
    campus: string
  }>()

  for (const meeting of meetings) {
    const day = normalizeDay(meeting.day)
    if (!day || !Number.isFinite(meeting.start) || !Number.isFinite(meeting.end)) continue
    const campus = meeting.campus?.trim() ?? ""
    const key = `${meeting.start}|${meeting.end}|${campus}`
    const group = groups.get(key) ?? {
      days: [],
      start: meeting.start,
      end: meeting.end,
      campus,
    }
    if (!group.days.includes(day)) group.days.push(day)
    groups.set(key, group)
  }

  return [...groups.values()]
    .sort((a, b) => mins(a.start) - mins(b.start))
    .map((group) => {
      const days = group.days
        .sort((a, b) => DAY_ORDER.indexOf(a as typeof DAY_ORDER[number]) - DAY_ORDER.indexOf(b as typeof DAY_ORDER[number]))
        .map((day) => DAY_SHORT[day])
        .join("/")
      const time = `${fmtTime(group.start)} – ${fmtTime(group.end)}`
      return `${days} ${time}${group.campus ? ` · ${group.campus}` : ""}`
    })
    .join(" · ")
}
