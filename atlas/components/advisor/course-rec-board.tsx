"use client"

import { useMemo, useState } from "react"
import { Info } from "lucide-react"
import { useRouter } from "next/navigation"
import { useActiveCalendar, useAddCalendarSection, useCalendars, useCoursesByCodes, useCreateCalendar, useSetActiveCalendar } from "@/atlas/lib/api"
import { resolveCalendarIdForTerm } from "@/atlas/lib/calendar-add"
import { isTerm } from "@/atlas/lib/terms"
import type { AppTheme } from "@/atlas/lib/theme"
import type { AdvisorSchedule, CourseFlag, RecommendedCourse } from "./shared"
import { CourseCard } from "@/atlas/components/courses/course-card"

/**
 * Renders the courses an advisor answer is about as hydrated cards — real titles,
 * credits, a rating dot, and an open/closed badge pulled from the live catalog —
 * instead of bare `198:344` codes in prose. Hydrates the codes in one request.
 */
export function CourseRecBoard({ codes, schedule, flags, t, isMobile }: { codes: RecommendedCourse[]; schedule?: AdvisorSchedule | null; flags?: CourseFlag[]; t: AppTheme; isMobile: boolean }) {
  const router = useRouter()
  const active = useActiveCalendar()
  const calendars = useCalendars()
  const createCal = useCreateCalendar()
  const setActiveCal = useSetActiveCalendar()
  const addSection = useAddCalendarSection()
  const [addResult, setAddResult] = useState<string | null>(null)
  const [addingAll, setAddingAll] = useState(false)

  const scheduleTerm = isTerm(schedule?.term)
    ? { year: schedule.year, term: schedule.term, campus: schedule.campus }
    : null
  const { data: courses = [], isLoading } = useCoursesByCodes(codes, true, scheduleTerm ?? undefined)
  // Only `annotate` findings are renderable: a `block` never ships an answer at
  // all, and a `retract`'s course has already been filtered out of `codes`, so
  // it has no card to sit under. Keyed by code because that is how a flag names
  // the card it belongs to.
  const flagsByCode = useMemo(() => {
    const out = new Map<string, CourseFlag[]>()
    for (const flag of flags ?? []) {
      if (flag.severity !== "annotate") continue
      const code = `${flag.subject}:${flag.number}`
      const list = out.get(code)
      if (list) list.push(flag)
      else out.set(code, [flag])
    }
    return out
  }, [flags])
  const suggested = useMemo(() => {
    const out = new Map<string, number>()
    for (const s of schedule?.sections ?? []) out.set(`${s.subject}:${s.number}`, s.index)
    return out
  }, [schedule])

  async function addAllToSchedule() {
    if (!scheduleTerm || !schedule || addingAll) return
    setAddingAll(true)
    setAddResult(null)
    let added = 0
    const unresolved: string[] = []
    try {
      const calendarId = await resolveCalendarIdForTerm(scheduleTerm, {
        active: active.data,
        calendars: calendars.data,
        createCal,
        setActiveCal,
      })
      for (const s of schedule.sections) {
        if (!Number.isFinite(s.index)) {
          unresolved.push(`${s.subject}:${s.number}`)
          continue
        }
        try {
          await addSection.mutateAsync({
            calendarId,
            subject: s.subject,
            number: s.number,
            index: s.index,
            added_by: "ai",
            note: "From your Atlas plan",
          })
          added += 1
        } catch {
          unresolved.push(`${s.subject}:${s.number} #${s.index}`)
        }
      }
      setAddResult(unresolved.length > 0 ? `Added ${added} · ${unresolved.length} unresolved` : `Added ${added}`)
    } finally {
      setAddingAll(false)
    }
  }

  if (codes.length === 0) return null
  if (isLoading) return <BoardShell t={t}><Skeleton t={t} n={Math.min(codes.length, 3)} /></BoardShell>
  if (courses.length === 0) return null

  const openFirst = courses
    .map((course, index) => ({ course, index, open: course.sections.some((s) => s.is_open) }))
    .sort((a, b) => Number(b.open) - Number(a.open) || a.index - b.index)

  return (
    <BoardShell t={t}>
      {scheduleTerm && schedule && schedule.sections.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={addAllToSchedule}
            disabled={addingAll}
            style={{
              border: "none",
              borderRadius: 8,
              background: t.accent,
              color: "#fff",
              fontSize: 12,
              fontWeight: 800,
              padding: "7px 11px",
              cursor: addingAll ? "default" : "pointer",
              fontFamily: t.sans,
              opacity: addingAll ? 0.72 : 1,
            }}
          >
            {addingAll ? "Adding…" : "Add all to Schedule"}
          </button>
          {addResult && (
            <span style={{ fontSize: 12, color: t.textSec }}>
              {addResult} ·{" "}
              <button
                type="button"
                onClick={() => router.push("/schedule")}
                style={{ border: "none", background: "transparent", color: t.accent, font: "inherit", fontWeight: 800, cursor: "pointer", padding: 0 }}
              >
                View in Schedule →
              </button>
            </span>
          )}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {openFirst.map(({ course }) => {
          const code = `${course.subject}:${course.number}`
          const courseFlags = flagsByCode.get(code) ?? []
          return (
            <div key={code} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <CourseCard
                course={course}
                t={t}
                openOnly={false}
                isMobile={isMobile}
                suggestedIndex={suggested.get(code)}
              />
              {courseFlags.map((flag) => (
                <CourseFlagNote key={`${code}:${flag.kind}`} flag={flag} t={t} />
              ))}
            </div>
          )
        })}
      </div>
    </BoardShell>
  )
}

/**
 * The uncertainty the verifier attached to one card.
 *
 * Deliberately quiet: this sits under an answer that SHIPPED, so it is a
 * caveat, not an error. `annotate` means the advice is probably right and Atlas
 * cannot confirm one part of it, and styling it as a failure would misdescribe
 * that and train students to ignore the row.
 */
function CourseFlagNote({ flag, t }: { flag: CourseFlag; t: AppTheme }) {
  return (
    <div
      style={{
        display: "flex",
        gap: 6,
        alignItems: "flex-start",
        padding: "6px 9px",
        borderLeft: `2px solid ${t.border}`,
        marginLeft: 4,
        fontSize: 12,
        lineHeight: 1.45,
        color: t.textSec,
        fontFamily: t.sans,
      }}
    >
      <Info size={13} style={{ flexShrink: 0, marginTop: 2, color: t.textMuted }} aria-hidden />
      <span>{flag.message}</span>
    </div>
  )
}

function BoardShell({ t, children }: { t: AppTheme; children: React.ReactNode }) {
  return (
    <div style={{ marginTop: 12, borderTop: `1px solid ${t.border}`, paddingTop: 12 }}>
      <div
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          color: t.textMuted,
          marginBottom: 8,
        }}
      >
        Courses in this answer
      </div>
      {children}
    </div>
  )
}

function Skeleton({ t, n }: { t: AppTheme; n: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {Array.from({ length: n }).map((_, i) => (
        <div
          key={i}
          style={{
            height: 64,
            background: t.surface,
            border: `1px solid ${t.border}`,
            borderRadius: 9,
            opacity: 0.6,
          }}
        />
      ))}
    </div>
  )
}
