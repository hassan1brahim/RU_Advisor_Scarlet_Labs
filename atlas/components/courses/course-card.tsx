"use client"

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react"

import { LocationLink } from "@/atlas/components/ui/location-link"
import { ReportProblemLink } from "@/atlas/components/bug-report-widget"
import type { AppTheme } from "@/atlas/lib/theme"
import type { Calendar, Course, Section, SemesterSelection } from "@/atlas/lib/types"
import { WatchSectionButton } from "@/atlas/components/courses/watch-section-button"
import { useActiveCalendar, useAddCalendarSection, useCalendars, useCompletedCourses, useCoursesByCodes, useCreateCalendar, useSetActiveCalendar } from "@/atlas/lib/api"
import { isPrereqAltMet } from "@/atlas/lib/graph-utils"
import { parsePrereqGroups, parsePrereqTitles, prereqCreditSet, prereqsMet } from "@/atlas/lib/prereqs"
import { resolveCalendarIdForTerm } from "@/atlas/lib/calendar-add"
import { Tip } from "@/atlas/components/ui/tooltip"
import { CoreCodeChips } from "@/atlas/components/ui/core-code-chips"
import { conflictSet, hydrateSections, interCampusGapWarnings, totalCourseCredits, uniqueCodes, type SchedSection } from "@/atlas/components/schedule/grid"
import { MiniSchedule } from "@/atlas/components/schedule/mini-schedule"
import { BottomSheet } from "@/atlas/components/ui/bottom-sheet"
import { formatCourseTitle, formatIndexNumber } from "@/atlas/lib/course-format"
import {
  fmtTime,
  formatMeetingDay,
  formatMeetingLocation,
} from "@/atlas/lib/meeting-format"
import { examCodeLabel } from "@/atlas/lib/final-exams"
import { gapKey, describeOverlap } from "@/atlas/lib/course-card-conflicts"
import type { CountsTowardChip } from "@/atlas/lib/counts-toward"

// Full meeting times/locations + exam code + section notes for one section,
// mirroring WebReg's "MEETING TIMES / LOCATIONS" column.
function SectionMeta({ section, t }: { section: Section; t: AppTheme }) {
  const meetings = section.meeting_times ?? []
  return (
    <div style={{ marginTop: 5, display: "flex", flexDirection: "column", gap: 3 }}>
      {meetings.length > 0 ? (
        meetings.map((mt, i) => {
          const loc = formatMeetingLocation(mt)
          return (
            <span key={i} style={{ fontSize: 11, color: t.textSec }}>
              <strong style={{ color: t.textPri, fontWeight: 600 }}>{formatMeetingDay(mt.day)}</strong>
              {" · "}{fmtTime(mt.start)} – {fmtTime(mt.end)}
              {loc ? <> · <LocationLink meeting={mt} loc={loc} color={t.red} /></> : ""}
            </span>
          )
        })
      ) : (
        <span style={{ fontSize: 11, color: t.textMuted }}>Meeting time TBA</span>
      )}
      {section.final_exam ? (
        <span style={{ fontSize: 10, color: t.textMuted }}>
          Final exam: {section.final_exam}
        </span>
      ) : null}
      {section.exam_code ? (
        <span style={{ fontSize: 10, color: t.textMuted }}>
          Rutgers exam code {section.exam_code}{examCodeLabel(section.exam_code) ? ` — ${examCodeLabel(section.exam_code)}` : ""}
        </span>
      ) : null}
      {section.special_permission ? (
        <span style={{ fontSize: 10, color: t.textMuted }}>Special permission: {section.special_permission}</span>
      ) : null}
      {section.open_to_text ? (
        <span style={{ fontSize: 10, color: t.textMuted }}>Open to: {section.open_to_text}</span>
      ) : null}
      {section.section_notes ? (
        <span style={{ fontSize: 10, color: t.textSec, fontStyle: "italic" }}>Note: {section.section_notes}</span>
      ) : null}
      {/* "as of", not "checked": `last_checked` is written by two paths that
          mean different things. The nightly sync writes it ONLY when a
          section's open/closed state flips, so a section that has been
          reliably open all semester carries a weeks-old value despite being
          seen every night. The monitor writes it on every poll, but only for
          sections someone is watching. The one statement true of both is that
          this is the timestamp of our most recent seat record — which is the
          "as of" stamp #509 asked for. It under-states freshness for stable
          sections rather than over-stating it, which is the safe direction. */}
      {section.last_checked ? (
        <span style={{ fontSize: 10, color: t.textMuted }}>
          Seat data as of {new Date(section.last_checked).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
        </span>
      ) : null}
    </div>
  )
}

// One line of "counts toward" chips; the rest collapse into "+N" so the row never wraps.
function CountsTowardRow({ chips, max, t }: { chips: CountsTowardChip[]; max: number; t: AppTheme }) {
  const shown = chips.slice(0, max)
  const hidden = chips.length - shown.length
  return (
    <span
      data-testid="counts-toward"
      title={chips.map((c) => c.detail).join("\n")}
      style={{ display: "flex", gap: 5, marginTop: 6, overflow: "hidden", whiteSpace: "nowrap" }}
    >
      <span style={{ fontSize: 10.5, color: t.textMuted, fontWeight: 600, flexShrink: 0 }}>Counts toward</span>
      {shown.map((chip) => (
        <span
          key={chip.key}
          style={{ fontSize: 10.5, fontWeight: 600, padding: "1px 7px", borderRadius: 20, background: t.accentBg, color: t.accent, overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}
        >
          {chip.label}
        </span>
      ))}
      {hidden > 0 && <span style={{ fontSize: 10.5, color: t.textMuted, fontWeight: 600, flexShrink: 0 }}>+{hidden}</span>}
    </span>
  )
}

function InfoMark() {
  return (
    <span aria-hidden="true" style={{ fontSize: 9, opacity: 0.72, marginLeft: 3 }}>
      ⓘ
    </span>
  )
}

function TooltipBadge({
  t,
  children,
  content,
  style,
}: {
  t: AppTheme
  children: ReactNode
  content: ReactNode
  style: CSSProperties
}) {
  return (
    <Tip t={t} content={content} tapToggle>
      <button
        type="button"
        style={{
          display: "inline-flex",
          alignItems: "center",
          border: "none",
          background: "transparent",
          font: "inherit",
          color: "inherit",
          cursor: "help",
          outline: "none",
          ...style,
        }}
      >
        {children}
      </button>
    </Tip>
  )
}

export function CourseCard({
  course: summaryCourse,
  t,
  openOnly,
  isMobile,
  suggestedIndex,
  expanded: controlledExpanded,
  onExpandedChange,
  targetCalendar,
  requireTargetCalendar = false,
  scheduleContext = false,
  onViewSchedule,
  countsToward,
}: {
  course: Course
  t: AppTheme
  openOnly: boolean
  isMobile: boolean
  suggestedIndex?: number
  expanded?: boolean
  onExpandedChange?: (expanded: boolean) => void
  targetCalendar?: Calendar
  /** A Schedule hand-off names the calendar to write to; never silently pick another. */
  requireTargetCalendar?: boolean
  scheduleContext?: boolean
  onViewSchedule?: () => void
  /** Open requirements this course still counts toward, from the student's audits (#1018). */
  countsToward?: CountsTowardChip[]
}) {
  const [internalExpanded, setInternalExpanded] = useState(suggestedIndex != null)
  const expanded = controlledExpanded ?? internalExpanded
  const setExpanded = (next: boolean | ((current: boolean) => boolean)) => {
    const value = typeof next === "function" ? next(expanded) : next
    if (controlledExpanded === undefined) setInternalExpanded(value)
    onExpandedChange?.(value)
  }
  const [showPrereqs, setShowPrereqs] = useState(false)
  const [descriptionExpanded, setDescriptionExpanded] = useState(false)

  // Schedule deep-links arrive after Courses mounts. Open the matching card
  // when that hand-off resolves instead of only honoring it on first render.
  useEffect(() => {
    if (suggestedIndex != null) setExpanded(true)
  }, [suggestedIndex])
  const { data: detailRows = [] } = useCoursesByCodes(
    [{ subject: summaryCourse.subject, number: summaryCourse.number }],
    expanded,
    { year: summaryCourse.year, term: summaryCourse.term, campus: summaryCourse.campus },
  )
  const course: Course = detailRows[0] ?? summaryCourse

  // "Prereqs met" is derived live from the student's transcript, not read from
  // the server's `course.prereqs_met`. That annotation rides in the courses
  // list, which is persisted cross-session (IndexedDB), so it can lag the real
  // transcript — the exact "shows met when it isn't" bug. The prerequisite
  // string is static and completed-courses is always fresh, so computing here
  // stays correct, and it also survives expand (byCodes returns prereqs_met:
  // null). See lib/prereqs.
  const { data: completedForPrereqs = [] } = useCompletedCourses()
  const prereqSet = useMemo(() => prereqCreditSet(completedForPrereqs), [completedForPrereqs])
  const prereqsMetLive = useMemo(
    () => prereqsMet(course.prerequisites, prereqSet),
    [course.prerequisites, prereqSet],
  )

  const active = useActiveCalendar()
  const calendars = useCalendars()
  const createCal = useCreateCalendar()
  const setActiveCal = useSetActiveCalendar()
  const addSection = useAddCalendarSection()
  const [preview, setPreview] = useState<SchedSection | null>(null)
  const [previewAdding, setPreviewAdding] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)

  // Add a section to a calendar for THIS course's term. A calendar is per-term,
  // so the backend rejects a section whose term/campus differs from the
  // calendar's. Reuse the active calendar when it matches; otherwise reuse an
  // existing same-term calendar (or create one) and make it active so the
  // Schedule tab shows the add.
  async function addToCalendar(index: number) {
    // Arriving from Schedule, the destination is named in the banner. If that
    // calendar has not loaded — or the request failed, or it was deleted — the
    // fallback below would quietly write to (or create) a different one while the
    // banner still claims otherwise. Refuse instead; the caller surfaces the reason.
    if (requireTargetCalendar && !targetCalendar) {
      throw new Error("That schedule hasn't loaded yet. Reopen it from the Schedule tab and try again.")
    }
    const calendarId = targetCalendar?.id ?? await resolveCalendarIdForTerm(
        { year: course.year, term: course.term, campus: course.campus },
        { active: active.data, calendars: calendars.data, createCal, setActiveCal },
      )
    await addSection.mutateAsync({
      calendarId, subject: course.subject, number: course.number, index, added_by: "user",
    })
  }

  // Index numbers already on the active calendar for THIS course's term, so the
  // "Added" state is derived from real calendar data and persists across the
  // 60s courses refetch (instead of a transient local flag that reverts).
  const calendarForCourse = targetCalendar ?? active.data
  const addedIndexes = useMemo(() => {
    const set = new Set<number>()
    const cal = calendarForCourse
    if (cal && cal.year === course.year && cal.term === course.term && cal.campus === course.campus) {
      for (const s of cal.sections) {
        if (s.subject === course.subject && s.number === course.number) set.add(s.index)
      }
    }
    return set
  }, [calendarForCourse, course.subject, course.number, course.year, course.term, course.campus])

  const activeSameTerm = calendarForCourse && calendarForCourse.year === course.year && calendarForCourse.term === course.term && calendarForCourse.campus === course.campus
    ? calendarForCourse
    : null
  const activeCodes = useMemo(
    () => uniqueCodes(activeSameTerm?.sections ?? []),
    [activeSameTerm?.sections],
  )
  const { data: activeCourses = [] } = useCoursesByCodes(
    activeCodes,
    activeCodes.length > 0,
    activeSameTerm ? { year: activeSameTerm.year, term: activeSameTerm.term, campus: activeSameTerm.campus } : undefined,
  )
  const existingPreviewSections = useMemo(
    () => activeSameTerm ? hydrateSections({
      sections: activeSameTerm.sections.map((s) => ({ subject: s.subject, number: s.number, index: s.index })),
      year: activeSameTerm.year,
      term: activeSameTerm.term,
      campus: activeSameTerm.campus,
    }, activeCourses) : [],
    [activeSameTerm, activeCourses],
  )

  const visibleSections = (openOnly ? course.sections.filter((s) => s.is_open) : course.sections)
    .slice()
    .sort((a, b) => Number(b.index_number === suggestedIndex) - Number(a.index_number === suggestedIndex))
  const openSections = course.sections.filter((s) => s.is_open).length
  const totalSections = course.sections.length

  // Whether each listed section fits the schedule the student already has, judged
  // by the same two rules the preview footer and the calendar use. Previewing one
  // section at a time to find that out means opening a sheet per row; the answer
  // belongs on the row you are choosing between.
  const sectionFit = useMemo(() => {
    const fit = new Map<number, { kind: "conflict" | "commute"; detail: string }>()
    if (existingPreviewSections.length === 0) return fit
    const commuteBefore = new Set(interCampusGapWarnings(existingPreviewSections).map(gapKey))
    for (const section of visibleSections) {
      const candidate = hydrateSections({
        sections: [{ subject: course.subject, number: course.number, index: section.index_number }],
        year: course.year, term: course.term, campus: course.campus,
      }, [course])[0]
      if (!candidate) continue
      const others = existingPreviewSections.filter((s) => s.index !== candidate.index)
      const clash = others.find((s) => conflictSet([candidate, s]).has(candidate.index))
      if (clash) { fit.set(section.index_number, { kind: "conflict", detail: clash.title }); continue }
      const commute = interCampusGapWarnings([...others, candidate]).find((w) => !commuteBefore.has(gapKey(w)))
      if (commute) fit.set(section.index_number, { kind: "commute", detail: `${commute.gapMin} min from ${commute.campusA} to ${commute.campusB}` })
    }
    return fit
  }, [existingPreviewSections, visibleSections, course])
  const rmpRatings = course.sections.map((s) => s.rating).filter((r): r is number => r !== null)
  const sirsScores = course.sections.map((s) => s.sirs_score).filter((r): r is number => r !== null)
  const bestRmp = rmpRatings.length > 0 ? Math.max(...rmpRatings) : null
  const bestSirs = sirsScores.length > 0 ? Math.max(...sirsScores) : null
  const bestRating = bestRmp ?? bestSirs

  const openBg = openSections > 0 ? t.greenBg : t.redBg
  const openColor = openSections > 0 ? t.green : t.red
  const openTooltip =
    openSections > 0
      ? `${openSections} open section${openSections === 1 ? "" : "s"} out of ${totalSections} total.`
      : `No open sections out of ${totalSections} total.`

  const ratingBg = bestRmp === null ? t.surfaceHov : bestRmp >= 4.0 ? t.greenBg : bestRmp >= 3.0 ? t.amberBg : t.redBg
  const ratingColor = bestRmp === null ? t.textMuted : bestRmp >= 4.0 ? t.green : bestRmp >= 3.0 ? t.amber : t.red
  const demandBadge = course.demand_band === "fills_fast"
    ? {
        label: "Fills fast",
        color: t.amber,
        background: t.amberBg,
        tooltip: "Even this course's most-available section was closed at least 99% of observed time this term. Based on at least seven days of seat history.",
      }
    : course.demand_band === "usually_open"
      ? {
          label: "Usually open",
          color: t.green,
          background: t.greenBg,
          tooltip: "Every section had seats available for at least 90% of observed time this term. Based on at least seven days of seat history.",
        }
      : null
  const previewExisting = preview ? existingPreviewSections.filter((section) => section.index !== preview.index) : existingPreviewSections
  const previewClash = preview
    ? previewExisting.find((section) => conflictSet([preview, section]).has(preview.index))
    : undefined
  // Only report travel THIS section introduces. interCampusGapWarnings scores every
  // pair in the set it is given, so a gap the student already had would otherwise be
  // narrated as a consequence of adding — and because the list is day-sorted, an older
  // warning can outrank the one the candidate actually causes. Diff against the
  // schedule as it stands instead, the way the conflict check above is candidate-scoped.
  const previewCommute = (() => {
    if (!preview) return undefined
    const before = new Set(interCampusGapWarnings(previewExisting).map(gapKey))
    return interCampusGapWarnings([...previewExisting, preview]).find((w) => !before.has(gapKey(w)))
  })()
  // A calendar holds SECTIONS, and one course can contribute two of them (a lecture
  // index and its recitation index), so fold to the course code before counting or
  // summing credits. MiniSchedule in this same sheet calls the raw length "sections",
  // which is honest; the credit total is shared via totalCourseCredits so the two
  // surfaces cannot disagree about the same schedule again.
  const previewSections = preview ? [...previewExisting, preview] : previewExisting
  const previewCourseCount = new Set(previewSections.map((section) => section.code)).size
  const previewCredits = totalCourseCredits(previewSections)

  async function addPreviewSection() {
    if (!preview || previewClash || previewAdding) return
    setPreviewAdding(true)
    setPreviewError(null)
    try {
      await addToCalendar(preview.index)
      setPreview(null)
    } catch (error) {
      setPreviewError(error instanceof Error ? error.message : "Couldn't add this section")
    } finally {
      setPreviewAdding(false)
    }
  }

  const detailContent = (
    <div data-testid="course-detail-content" style={{ padding: isMobile ? "14px 16px 18px" : "14px 16px 16px" }}>
      {!isMobile && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontFamily: t.mono, color: t.accent, fontSize: 12, fontWeight: 800 }}>{course.subject}:{course.number}</div>
          <div style={{ color: t.textPri, fontSize: 15, fontWeight: 800, marginTop: 3 }}>{formatCourseTitle(course.title)}</div>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "9px 11px", marginBottom: 12, borderRadius: 9, background: t.bg, border: `1px solid ${t.border}`, color: t.textSec, fontSize: 11, fontWeight: 700 }}>
        <span>{course.credits ?? "?"} credits</span>
        <span aria-hidden="true" style={{ color: t.textMuted }}>·</span>
        <span>{openSections} of {totalSections} open</span>
        <span aria-hidden="true" style={{ color: t.textMuted }}>·</span>
        <span>Best rating {bestRating !== null ? bestRating.toFixed(1) : "N/A"}</span>
        {(course.core_codes?.length ?? 0) > 0 && (
          <>
            <span aria-hidden="true" style={{ color: t.textMuted }}>·</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
              Core <CoreCodeChips t={t} codes={course.core_codes} />
            </span>
          </>
        )}
        {course.synopsis_url && (
          <a
            href={course.synopsis_url}
            target="_blank"
            rel="noopener noreferrer"
            style={{ marginLeft: "auto", color: t.accent, fontWeight: 800, whiteSpace: "nowrap" }}
          >
            Synopsis ↗
          </a>
        )}
      </div>

      <div style={{ padding: "9px 11px", marginBottom: 12, borderRadius: 9, background: prereqsMetLive === false ? t.amberBg : t.accentBg, border: `1px solid ${prereqsMetLive === false ? t.amber : t.border}`, color: t.textSec, fontSize: 11 }}>
        <strong style={{ color: prereqsMetLive === false ? t.amber : t.textPri }}>
          {prereqsMetLive === true ? "✓ Prerequisites met" : prereqsMetLive === false ? "Prerequisites missing" : course.prerequisites ? "Prerequisites" : "No prerequisites listed"}
        </strong>
        {course.prerequisites && (
          <button onClick={() => setShowPrereqs(true)} style={{ marginLeft: 8, fontSize: 11, color: t.accent, background: "none", border: "none", cursor: "pointer", padding: 0, textDecoration: "underline" }}>
            View details
          </button>
        )}
      </div>

      <section aria-labelledby={`${course.subject}-${course.number}-sections`} style={{ marginBottom: 14 }}>
        <h3 id={`${course.subject}-${course.number}-sections`} style={{ fontSize: 12, fontWeight: 800, color: t.textPri, margin: "0 0 8px" }}>
          Sections {openOnly && openSections < totalSections ? `(${openSections} open shown)` : ""}
        </h3>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {visibleSections.map((section) => (
            <SectionRow
              key={section.index_number}
              section={section}
              t={t}
              isMobile={isMobile}
              onAdd={addToCalendar}
              isAdded={addedIndexes.has(section.index_number)}
              isSuggested={section.index_number === suggestedIndex}
              fit={sectionFit.get(section.index_number)}
              scheduleContext={scheduleContext}
              onViewSchedule={onViewSchedule}
              semester={{ year: course.year, term: course.term, campus: course.campus }}
              onPreview={() => {
                const candidate = hydrateSections({
                  sections: [{ subject: course.subject, number: course.number, index: section.index_number }],
                  year: course.year,
                  term: course.term,
                  campus: course.campus,
                }, [course])[0]
                if (candidate) setPreview(candidate)
              }}
            />
          ))}
          {visibleSections.length === 0 && <p style={{ fontSize: 11, color: t.textMuted }}>No open sections this semester.</p>}
        </div>
      </section>

      <section style={{ background: t.bg, border: `1px solid ${t.border}`, borderRadius: 8, padding: "9px 12px", marginBottom: 12 }}>
        <h3 style={{ fontSize: 10, color: t.textMuted, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", margin: "0 0 4px" }}>Description</h3>
        <p style={{ fontSize: 12, color: t.textSec, lineHeight: 1.55, margin: 0, ...(!descriptionExpanded ? { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" } : {}) }}>
          {course.course_description?.trim() || "No course description available for this course yet."}
        </p>
        {course.course_description && course.course_description.length > 120 && (
          <button type="button" onClick={() => setDescriptionExpanded((value) => !value)} style={{ marginTop: 6, padding: 0, border: 0, background: "transparent", color: t.accent, fontSize: 11, fontWeight: 700 }}>
            {descriptionExpanded ? "Show less" : "Read more"}
          </button>
        )}
      </section>

      {(course.course_notes || course.subject_notes) && (
        <section>
          <h3 style={{ fontSize: 12, fontWeight: 800, color: t.textPri, margin: "0 0 8px" }}>Additional course details</h3>
          {course.course_notes && <div style={{ background: t.bg, border: `1px solid ${t.border}`, borderRadius: 8, padding: "8px 12px", marginBottom: 8, fontSize: 11, color: t.textSec, lineHeight: 1.5 }}><strong style={{ color: t.textPri }}>Course notes:</strong> {course.course_notes}</div>}
          {course.subject_notes && <div style={{ background: t.bg, border: `1px solid ${t.border}`, borderRadius: 8, padding: "8px 12px", fontSize: 11, color: t.textSec, lineHeight: 1.5 }}><strong style={{ color: t.textPri }}>Subject {course.subject} notes:</strong> {course.subject_notes}</div>}
        </section>
      )}

      {showPrereqs && <PrereqModal prereqString={course.prerequisites} onClose={() => setShowPrereqs(false)} t={t} />}
      <div style={{ marginTop: 12, textAlign: "right" }}>
        <ReportProblemLink
          topic={{
            kind: "course",
            id: `${course.subject}:${course.number} ${course.year ?? ""}${course.term ?? ""} ${course.campus ?? ""}`.trim(),
            label: `${course.subject}:${course.number} ${formatCourseTitle(course.title)}`,
          }}
          color={t.textMuted}
        />
      </div>
    </div>
  )

  return (
    <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 10, overflow: "hidden" }}>
      <div
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("button")) return
          setExpanded((value) => !value)
        }}
        style={{
          width: "100%", display: "flex", flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "stretch" : "center", justifyContent: "space-between",
          padding: "12px 16px", background: "transparent", gap: 12, boxSizing: "border-box", cursor: "pointer",
        }}
      >
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          aria-label={`${course.subject}:${course.number} ${formatCourseTitle(course.title)}`}
          style={{
            flex: 1,
            minWidth: 0,
            padding: 0,
            background: "transparent",
            border: "none",
            cursor: "pointer",
            textAlign: "left",
            fontSize: 13,
            fontWeight: 600,
            color: t.textPri,
            fontFamily: t.sans,
          }}
        >
          <span style={{ display: "block", fontFamily: t.mono, fontSize: 12, color: t.accent, marginBottom: 4 }}>
            {course.subject}:{course.number}
          </span>
          <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", lineHeight: 1.35 }}>
            {formatCourseTitle(course.title)}
          </span>
          {countsToward && countsToward.length > 0 && (
            <CountsTowardRow chips={countsToward} max={isMobile ? 2 : 3} t={t} />
          )}
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0, flexWrap: "wrap" }}>
          {demandBadge && (
            <TooltipBadge
              t={t}
              content={demandBadge.tooltip}
              style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: demandBadge.background, color: demandBadge.color, fontWeight: 700 }}
            >
              {demandBadge.label} <InfoMark />
            </TooltipBadge>
          )}
          <TooltipBadge
            t={t}
            content={openTooltip}
            style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: openBg, color: openColor, fontWeight: 600 }}
          >
            {openSections} of {totalSections} open
          </TooltipBadge>
          {bestSirs !== null && (
            <TooltipBadge
              t={t}
              content="SIRS: Student Instructional Rating Survey, Rutgers' official end-of-term student ratings of the course and instructor (1-5). Showing the best section's score."
              style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: "rgba(59,130,246,0.12)", color: "#3b82f6", fontWeight: 600 }}
            >
              {bestSirs.toFixed(1)} SIRS <InfoMark />
            </TooltipBadge>
          )}
          {(bestRmp !== null || bestSirs === null) && (
            <TooltipBadge
              t={t}
              content={
                bestRmp !== null
                  ? "RateMyProfessors: community-sourced instructor rating (1-5). Showing the best section's score."
                  : "No RateMyProfessors rating is available for these sections."
              }
              style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: ratingBg, color: ratingColor, fontWeight: 600 }}
            >
              {bestRmp !== null ? `${bestRmp.toFixed(1)} RMP` : "N/A"} <InfoMark />
            </TooltipBadge>
          )}
          {prereqsMetLive != null && (
            <TooltipBadge
              t={t}
              content={
                prereqsMetLive
                  ? "You've cleared this course's prerequisites based on your completed courses."
                  : "You haven't cleared all of this course's prerequisites yet, based on your completed courses."
              }
              style={{
                fontSize: 11,
                padding: "2px 8px",
                borderRadius: 20,
                background: prereqsMetLive ? t.greenBg : t.amberBg,
                color: prereqsMetLive ? t.green : t.amber,
                fontWeight: 600,
              }}
            >
              {prereqsMetLive ? "✓ Prerequisites met" : "Prerequisites missing"} <InfoMark />
            </TooltipBadge>
          )}
          <CoreCodeChips t={t} codes={course.core_codes} />
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse course details" : "Expand course details"}
            style={{ background: "transparent", border: "none", padding: 2, cursor: "pointer", lineHeight: 1 }}
          >
            <span style={{ fontSize: 10, color: t.textMuted, transform: expanded ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.15s", display: "inline-block" }}>▼</span>
          </button>
        </div>
      </div>

      {expanded && (isMobile ? (
        <BottomSheet
          open
          title={`${course.subject}:${course.number} · ${formatCourseTitle(course.title)}`}
          onClose={() => setExpanded(false)}
          t={t}
        >
          {detailContent}
        </BottomSheet>
      ) : (
        <div style={{ borderTop: `1px solid ${t.border}` }}>{detailContent}</div>
      ))}
      {preview && (
        <BottomSheet
          open
          title={`Preview ${preview.code} section ${preview.section ?? ""}`.trim()}
          onClose={() => { setPreview(null); setPreviewError(null) }}
          t={t}
          // Five weekday columns: the default cap squeezes them.
          desktopMaxWidth={980}
          footer={(
            <div style={{ display: "grid", gap: 10 }}>
              <div role="status" style={{ padding: "9px 10px", borderRadius: 9, background: previewClash ? t.redBg : previewCommute ? t.amberBg : t.greenBg, color: previewClash ? t.red : previewCommute ? t.amber : t.green, fontSize: 11, fontWeight: 700, lineHeight: 1.45 }}>
                {previewClash
                  ? `⚠️ Time conflict: ${describeOverlap(preview, previewClash)}`
                  : previewCommute
                    ? `⚠️ Campus travel: ${previewCommute.gapMin} minutes from ${previewCommute.campusA} to ${previewCommute.campusB} on ${formatMeetingDay(previewCommute.day)}.`
                    : "✓ No time conflicts or campus-travel warnings"}
                <div style={{ marginTop: 3, color: t.textSec, fontWeight: 600 }}>{previewCourseCount} courses · {previewCredits.toFixed(0)} credits after adding</div>
                {previewError && <div style={{ color: t.red, marginTop: 4 }}>{previewError}</div>}
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button type="button" onClick={() => { setPreview(null); setPreviewError(null) }} style={{ border: `1px solid ${t.borderMed}`, borderRadius: 8, background: t.surface, color: t.textSec, padding: "8px 12px", fontSize: 12, fontWeight: 700 }}>
                  {previewClash ? "Choose another section" : "Cancel"}
                </button>
                {!previewClash && (
                  <button type="button" onClick={() => void addPreviewSection()} disabled={previewAdding || addedIndexes.has(preview.index)} style={{ border: 0, borderRadius: 8, background: t.accent, color: t.accentInk, padding: "8px 13px", fontSize: 12, fontWeight: 800, opacity: previewAdding || addedIndexes.has(preview.index) ? 0.6 : 1 }}>
                    {addedIndexes.has(preview.index) ? "Already added" : previewAdding ? "Adding…" : "Add section"}
                  </button>
                )}
              </div>
            </div>
          )}
        >
          <div style={{ padding: 14 }}>
            <MiniSchedule existing={previewExisting} candidate={preview} t={t} />
          </div>
        </BottomSheet>
      )}
    </div>
  )
}

function SectionRow({ section, t, isMobile, onAdd, isAdded, isSuggested, onPreview, fit, scheduleContext, onViewSchedule, semester }: { section: Section; t: AppTheme; isMobile: boolean; onAdd: (index: number) => Promise<void>; isAdded: boolean; isSuggested?: boolean; onPreview: () => void; fit?: { kind: "conflict" | "commute"; detail: string }; scheduleContext: boolean; onViewSchedule?: () => void; semester: SemesterSelection }) {
  const isOpen = section.is_open
  const statusBg = isOpen ? t.greenBg : t.redBg
  const statusColor = isOpen ? t.green : t.red

  // Resting state is driven by `isAdded` (derived from the active calendar);
  // local state only covers the in-flight / error transitions.
  const [addState, setAddState] = useState<"idle" | "adding" | "error">("idle")
  const [addError, setAddError] = useState<string | null>(null)
  async function handleAdd() {
    if (addState === "adding" || isAdded) return
    setAddState("adding")
    setAddError(null)
    try {
      await onAdd(section.index_number)
      setAddState("idle") // `isAdded` flips true on the calendar refetch
    } catch (e) {
      setAddError(e instanceof Error ? e.message : "Couldn't add to calendar")
      setAddState("error")
      setTimeout(() => setAddState("idle"), 4000)
    }
  }
  const added = isAdded && addState !== "error"
  const addLabel = added ? "✓ Added" : addState === "adding" ? "Adding…" : addState === "error" ? "✕ Failed" : "+ Add"

  const rmpRating = section.rating
  const sirsScore = section.sirs_score
  const ratingDot = (rmpRating ?? sirsScore) === null ? t.textMuted
    : (rmpRating ?? sirsScore)! >= 4.0 ? t.green
    : (rmpRating ?? sirsScore)! >= 3.0 ? t.amber : t.red

  return (
    <div style={{ padding: "10px 11px", background: isSuggested ? t.accentBg : t.bg, borderRadius: 9, border: isSuggested ? `1px solid ${t.accent}` : `1px solid ${t.border}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: statusBg, color: statusColor, fontWeight: 600, whiteSpace: "nowrap" }}>
            {isOpen ? "Open" : "Closed"}
          </span>
          <span style={{ fontSize: 11, color: t.textPri, fontFamily: "var(--font-mono, monospace)", whiteSpace: "nowrap" }}>
            Section {section.section_number}
          </span>
          {isSuggested && (
            <span style={{ fontSize: 10, color: t.accent, fontWeight: 800, whiteSpace: "nowrap" }}>
              ★ Atlas's pick
            </span>
          )}
        </div>
        <span style={{ fontSize: 10, color: t.textMuted, whiteSpace: "nowrap" }}>Index {formatIndexNumber(section.index_number) ?? section.index_number}</span>
      </div>
      <div style={{ marginTop: 7, fontSize: 12, color: t.textPri, fontWeight: 700 }}>
        {section.prof_full_name || section.instructor || "Instructor TBA"}
      </div>
      <SectionMeta section={section} t={t} />
      {fit && (
        <div style={{ marginTop: 6, padding: "5px 8px", borderRadius: 7, fontSize: 10, fontWeight: 700, lineHeight: 1.4, background: fit.kind === "conflict" ? t.redBg : t.amberBg, color: fit.kind === "conflict" ? t.red : t.amber }}>
          {fit.kind === "conflict" ? `Conflicts with ${fit.detail}` : `Tight campus connection · ${fit.detail}`}
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
          {sirsScore !== null && (
            <TooltipBadge
              t={t}
              content="SIRS: Student Instructional Rating Survey, Rutgers' official end-of-term student ratings of this course and instructor section (1-5)."
              style={{ gap: 3, fontSize: 11, color: t.textSec }}
            >
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: ratingDot, flexShrink: 0 }} />
              SIRS {sirsScore.toFixed(1)}
              <InfoMark />
            </TooltipBadge>
          )}
          {rmpRating !== null && (
            <TooltipBadge
              t={t}
              content="RateMyProfessors: community-sourced instructor rating for this section's instructor (1-5)."
              style={{ gap: 3, fontSize: 11, color: t.textSec }}
            >
              {sirsScore === null && <span style={{ width: 6, height: 6, borderRadius: "50%", background: ratingDot, flexShrink: 0 }} />}
              RMP {rmpRating.toFixed(1)}
              <InfoMark />
            </TooltipBadge>
          )}
          {sirsScore === null && rmpRating === null && (
            <TooltipBadge
              t={t}
              content="No RateMyProfessors rating is available for this section."
              style={{ fontSize: 11, color: t.textMuted }}
            >
              N/A <InfoMark />
            </TooltipBadge>
          )}
          {section.difficulty !== null && (
            <span style={{ fontSize: 10, color: t.textMuted }}>Difficulty {section.difficulty.toFixed(1)}</span>
          )}
          {section.would_take_again !== null && (
            <span style={{ fontSize: 10, color: t.textMuted }}>Would take again {Math.round(section.would_take_again)}%</span>
          )}
      </div>
      {section.top_tags.length > 0 && (
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 7 }}>
          {section.top_tags.slice(0, 2).map((tag) => (
            <span key={tag} style={{ fontSize: 9, padding: "1px 6px", borderRadius: 20, background: t.surfaceHov, color: t.textMuted, border: `1px solid ${t.border}` }}>
              {tag}
            </span>
          ))}
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          {scheduleContext && added ? (
            <button type="button" onClick={onViewSchedule} style={{ fontSize: 11, fontWeight: 700, color: t.green, background: t.greenBg, border: `1px solid ${t.green}`, borderRadius: 7, padding: "5px 10px" }}>
              Added · View schedule
            </button>
          ) : (
          <button
            type="button"
            onClick={onPreview}
            style={{
              fontSize: 11, fontWeight: 600, whiteSpace: "nowrap",
              color: t.textSec,
              background: t.surface,
              border: `1px solid ${t.borderMed}`,
              borderRadius: 7,
              padding: "4px 9px",
              cursor: "pointer",
            }}
          >
            {scheduleContext ? "Preview in schedule" : "Preview"}
          </button>
          )}
          {!scheduleContext && (
          <button
            onClick={handleAdd}
            disabled={addState === "adding" || added}
            title={addState === "error" ? addError ?? undefined : undefined}
            style={{
              fontSize: 11, fontWeight: 600, whiteSpace: "nowrap",
              color: added ? t.green : addState === "error" ? t.red : t.accent,
              background: t.surface, border: `1px solid ${added ? t.green : t.borderMed}`,
              borderRadius: 7, padding: "4px 10px", cursor: addState === "adding" || added ? "default" : "pointer",
            }}
          >
            {addLabel}
          </button>
          )}
          {!isOpen && <WatchSectionButton indexNumber={section.index_number} semester={semester} t={t} />}
      </div>
    </div>
  )
}

/**
 * The "View prerequisites" modal. Renders the *structured* prereq tree (an OR
 * of AND-of-OR groups), not a naive text split. Splitting the raw string on
 * " or " used to shatter each "(A or B)" alternative across separate cards.
 * Grouping and each code's name both come from the course's own prereq string.
 */
function PrereqModal({
  prereqString,
  onClose,
  t,
}: {
  prereqString: string | null
  onClose: () => void
  t: AppTheme
}) {
  // Parsed from the course's OWN prerequisite string — the same value the
  // "Prerequisites met" chip reads. This used to fetch /api/prereqs/:sub/:num,
  // which is pinned to New Brunswick: for a Newark or Camden course it either
  // 404'd (rendered as "No prerequisites required", contradicting the chip) or,
  // when the number also existed in NB, silently returned NEW BRUNSWICK's
  // prerequisites for a course taught on another campus. The string is already
  // in hand, already campus-correct, and parsePrereqGroups is the same parser
  // the endpoint ran — so deriving it here removes both failure modes and
  // leaves the chip and this modal with a single source that cannot disagree.
  const groups = useMemo(() => parsePrereqGroups(prereqString), [prereqString])

  // Course names come from the prereq string itself (WebReg embeds them inline),
  // so a prereq offered only in other terms still gets labelled — the catalog
  // lookup we used before returned nothing for out-of-term codes.
  const titleByCode = useMemo(() => parsePrereqTitles(prereqString), [prereqString])
  const { data: completed = [] } = useCompletedCourses()
  // Same clearance set the chip and the server use: passing grade + not flipped
  // off. Keeps a course's green check in step with whether it clears the prereq.
  const completedKeys = useMemo(() => prereqCreditSet(completed), [completed])

  const codeChip = (code: string) => {
    const done = completedKeys.has(code)
    const title = titleByCode[code]
    return (
      <span style={{ display: "inline-flex", alignItems: "baseline", gap: 5, flexWrap: "wrap" }}>
        <span style={{ fontFamily: t.mono, fontWeight: 700, color: done ? t.green : t.textPri }}>
          {done && "✓ "}{code}
        </span>
        {title && <span style={{ color: t.textMuted }}>{title}</span>}
      </span>
    )
  }

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ display: "flex", flexDirection: "column", background: t.bgRaised, border: `1px solid ${t.borderMed}`, borderRadius: 20, padding: "20px 24px", maxWidth: 480, width: "90%", maxHeight: "85vh", boxShadow: t.shadowCard, fontFamily: t.sans }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexShrink: 0 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: t.textPri }}>Prerequisites</span>
          <button onClick={onClose} aria-label="Close prerequisites" style={{ background: "none", border: "none", color: t.textMuted, cursor: "pointer", fontSize: 14 }}>✕</button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, overflowY: "auto", minHeight: 0 }}>
          {groups.length === 0 ? (
            <p style={{ fontSize: 12, color: t.textMuted, margin: 0 }}>No prerequisites required.</p>
          ) : (
            groups.map((alt, i) => {
              const met = isPrereqAltMet(alt, completedKeys)
              return (
                <div key={i}>
                  {i > 0 && <div style={{ fontSize: 10, color: t.textMuted, fontWeight: 600, textAlign: "center", margin: "4px 0" }}>OR</div>}
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, background: met ? t.accentBg : t.surface, border: `1px solid ${met ? t.accent : t.border}`, borderRadius: 8, padding: "8px 12px", fontSize: 12, color: t.textSec, lineHeight: 1.5 }}>
                    {alt.map((comp, ci) => (
                      <span key={ci} style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                        {ci > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: t.textMuted, textTransform: "uppercase", letterSpacing: "0.06em" }}>and</span>}
                        <span style={comp.length > 1
                          ? { display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 6, border: `1px dashed ${t.border}`, borderRadius: 6, padding: "3px 7px" }
                          : { display: "inline-flex", alignItems: "center" }}>
                          {comp.map((code, coi) => (
                            <span key={code} style={{ display: "inline-flex", alignItems: "baseline", gap: 6 }}>
                              {coi > 0 && <span style={{ fontSize: 10, fontStyle: "italic", color: t.textMuted }}>or</span>}
                              {codeChip(code)}
                            </span>
                          ))}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
