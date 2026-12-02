"use client"

import type { AppTheme } from "@/atlas/lib/theme"
import { CalendarGrid } from "./calendar-grid"
import { conflictSet, DAY_ORDER, totalCourseCredits, type SchedSection } from "./grid"

/**
 * Compact schedule preview (used e.g. before adding a section from search).
 * Reuses the real CalendarGrid's packing + conflict rendering in `compact`
 * mode so a clash looks exactly like it does on the main Schedule tab, and
 * `showLabels` so each tile carries its course code + the same hover card
 * (time/room/instructor/rating) the Schedule tab shows.
 */
export function MiniSchedule({
  existing,
  candidate,
  t,
}: {
  existing: SchedSection[]
  candidate: SchedSection
  t: AppTheme
}) {
  const sections = [...existing, candidate]
  const conflicts = conflictSet(sections)
  const candidateConflicts = conflicts.has(candidate.index)
  const totalCredits = totalCourseCredits(sections)
  const days = DAY_ORDER.slice(0, 5)

  const colorFor = (s: SchedSection) =>
    s.index === candidate.index
      ? { bg: t.accentBg, bar: t.accent, text: t.accent }
      : { bg: t.surfaceHov, bar: t.borderStr, text: t.textSec }

  return (
    <div style={{ width: "min(720px, 92vw)", maxWidth: "100%", fontFamily: t.sans, color: t.textPri }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 900 }}>Schedule preview</div>
          <div style={{ fontSize: 11, color: t.textMuted }}>{sections.length} sections · {totalCredits.toFixed(0)} credits</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 4 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10, color: t.textMuted }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: t.accentBg, borderLeft: `3px solid ${t.accent}` }} /> Adding
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10, color: t.textMuted }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: t.surfaceHov, borderLeft: `3px solid ${t.borderStr}` }} /> Already on schedule
            </span>
          </div>
        </div>
        {candidateConflicts && (
          <span style={{ fontSize: 11, fontWeight: 800, color: t.red, background: t.redBg, border: `1px solid ${t.red}`, borderRadius: 999, padding: "3px 9px" }}>
            ⚠ conflicts with current schedule
          </span>
        )}
      </div>
      <CalendarGrid sections={sections} days={days} conflicts={conflicts} t={t} compact showLabels colorFor={colorFor} />
      {candidate.async && (
        <div style={{ marginTop: 8, fontSize: 11, color: t.textMuted }}>
          Candidate section has no fixed meeting time.
        </div>
      )}
    </div>
  )
}
