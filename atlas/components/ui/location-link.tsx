"use client"

import { locationLink } from "@/atlas/lib/meeting-format"
import type { MeetingTime } from "@/atlas/lib/types"

// One renderer for every place a class location appears: the Courses tab, the
// calendar hover card (Schedule, Social's shared week, the Home overlay) and
// Home's next-class card. Shared so the three cannot drift on WHAT they link
// to or on how they announce it.
//
// A room page and a building pin answer different questions, so the accessible
// name says which one this is. Both get the same colour on purpose: they are
// equally real links, and inventing a second visual treatment would imply a
// difference in confidence rather than in precision. The distinction a student
// needs before clicking is carried by the title and the accessible name.
export function LocationLink({
  meeting,
  loc,
  color,
}: {
  meeting: Pick<MeetingTime, "campus" | "building" | "room">
  /** The text to render, e.g. "TIL 232". Already formatted by the caller. */
  loc: string
  color: string
}) {
  const link = locationLink(meeting)
  if (!link) return <>{loc}</>
  const label =
    link.kind === "room"
      ? `Classroom details for ${loc}`
      : `Map of ${link.name}`
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      title={link.kind === "room" ? `Classroom details for ${loc}` : `Building map: ${link.name}`}
      style={{ color, fontWeight: 650 }}
    >
      {loc}
    </a>
  )
}
