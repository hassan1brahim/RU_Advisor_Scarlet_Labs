/**
 * Conflict wording for a course card's sections.
 * Moved verbatim out of course-card.tsx (#813).
 */
import { mins, type InterCampusGapWarning, type SchedSection } from "@/atlas/components/schedule/grid"
import { fmtTime, formatMeetingDay } from "@/atlas/lib/meeting-format"

/** Identity for an inter-campus warning, so "already there" can be told from "just introduced". */
export function gapKey(w: InterCampusGapWarning): string {
  return `${w.day}|${w.aTitle}|${w.bTitle}|${w.campusA}|${w.campusB}|${w.gapMin}`
}

export function describeOverlap(candidate: SchedSection, existing: SchedSection): string {
  for (const candidateMeeting of candidate.meetings) {
    for (const existingMeeting of existing.meetings) {
      if (candidateMeeting.day !== existingMeeting.day) continue
      const start = Math.max(mins(candidateMeeting.start), mins(existingMeeting.start))
      const end = Math.min(mins(candidateMeeting.end), mins(existingMeeting.end))
      if (start >= end) continue
      const military = (minutes: number) => Math.floor(minutes / 60) * 100 + (minutes % 60)
      return `${candidate.title} overlaps ${existing.title} on ${formatMeetingDay(candidateMeeting.day)}, ${fmtTime(military(start))}–${fmtTime(military(end))}.`
    }
  }
  return `${candidate.title} overlaps ${existing.title}.`
}
