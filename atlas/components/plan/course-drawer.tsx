"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { CheckCircle2, X, XCircle } from "lucide-react"

import { AtlasButton } from "@/atlas/components/ui/atlas-controls"
import { useDialogChrome } from "@/atlas/components/ui/use-dialog-chrome"
import {
  useCoursesByCodes,
  type DegreePlanCourse,
  type PlannedCourseInput,
} from "@/atlas/lib/api"
import {
  capturePlanWrite,
  type PlanWriteAction,
} from "@/atlas/lib/plan-analytics"
import { formatCourseTitle } from "@/atlas/lib/course-format"
import { coreCodeName } from "@/atlas/lib/core-codes"
import { prereqCreditBy } from "@/atlas/lib/plan-eligibility"
import { parsePrereqGroups, parsePrereqTitles, prereqsMet } from "@/atlas/lib/prereqs"
import type { AppTheme } from "@/atlas/lib/theme"
import { termLabel } from "@/atlas/lib/terms"
import type { CompletedCourse, Term } from "@/atlas/lib/types"

export type DrawerCourse = {
  code: string
  title: string | null
  credits: number | null
  requirementTitles?: string[]
  offeringNote?: string | null
  prerequisiteWarning?: string | null
}

export function CourseDrawer({
  course,
  semester,
  terms,
  plan,
  completed,
  existing,
  saving,
  t,
  isMobile,
  onClose,
  onReplace,
}: {
  course: DrawerCourse
  semester: { year: string; term: Term }
  terms: { year: string; term: Term }[]
  plan: DegreePlanCourse[]
  completed: CompletedCourse[]
  existing?: DegreePlanCourse
  saving: boolean
  t: AppTheme
  isMobile: boolean
  onClose: () => void
  onReplace: (courses: PlannedCourseInput[]) => Promise<unknown>
}) {
  const [detailStack, setDetailStack] = useState([course.code])
  const activeCode = detailStack.at(-1) ?? course.code
  const [activeSubject, activeNumber] = activeCode.split(":")
  const [subject, number] = course.code.split(":")
  const detailsQuery = useCoursesByCodes(
    [{ subject: activeSubject, number: activeNumber }],
    true,
    { ...semester, campus: "NB" },
    { latest: true },
  )
  const details = detailsQuery.data?.[0]
  // Settled with no row at all: the course has no offering on record.
  const unknown = !detailsQuery.isLoading && !details
  const fromOlderTerm =
    details && (details.year !== semester.year || details.term !== semester.term)
  const prerequisiteGroups = parsePrereqGroups(details?.prerequisites)
  const [aboutOpen, setAboutOpen] = useState(false)
  useEffect(() => setAboutOpen(false), [activeCode])
  const prerequisiteTitles = parsePrereqTitles(details?.prerequisites)
  const credit = prereqCreditBy(completed, plan, semester, activeCode)
  // true / false / null (no prerequisites); undefined while unknown.
  const eligible = details ? prereqsMet(details.prerequisites, credit.credits) : undefined
  const [moveTarget, setMoveTarget] = useState(
    `${semester.year}:${semester.term}`,
  )
  const [mounted, setMounted] = useState(false)
  const overlayRef = useRef<HTMLDivElement>(null)
  useEffect(() => setMounted(true), [])

  // Escape and the scroll lock used to live here; the focus trap, focus
  // restoration and inert background were missing entirely despite the
  // `aria-modal` on the panel below (#809).
  useDialogChrome({ open: mounted, onClose, dialogRef: overlayRef, overlayRef })

  const replace = async (
    action: PlanWriteAction,
    target?: { year: string; term: Term },
  ) => {
    const properties = {
      code: course.code,
      target_term: target ? `${target.year}:${target.term}` : undefined,
    }
    capturePlanWrite(action, "attempted", properties)
    const without = plan.filter(
      (item) => `${item.subject}:${item.number}` !== course.code,
    )
    const next = target
      ? [...without, { subject, number, ...target }]
      : without
    try {
      await onReplace(
        next.map(({ subject, number, year, term }) => ({
          subject,
          number,
          year,
          term,
        })),
      )
      capturePlanWrite(action, "succeeded", properties)
      onClose()
    } catch {
      capturePlanWrite(action, "failed", properties)
    }
  }
  if (!mounted) return null
  return createPortal(
    <div ref={overlayRef} className="plan-drawer-overlay" onClick={onClose}>
      <style>{`
        .plan-drawer-overlay {
          position: fixed; inset: 0; z-index: 220;
          background: rgba(0,0,0,.48); display: flex;
          justify-content: flex-end;
        }
        .plan-course-drawer {
          width: min(520px, 100%); height: 100%; overflow-y: auto;
        }
        @media (max-width: 767px) {
          .plan-drawer-overlay { align-items: flex-end; }
          .plan-course-drawer {
            width: 100%; height: min(88vh, 760px);
            border-radius: 14px 14px 0 0;
          }
        }
      `}</style>
      <aside
        className="plan-course-drawer"
        data-mobile-layout={isMobile}
        role="dialog"
        aria-modal="true"
        aria-label={`Course details for ${course.code}`}
        onClick={(event) => event.stopPropagation()}
        style={{
          background: t.bgRaised,
          color: t.textPri,
          padding: 22,
          boxShadow: "-12px 0 40px rgba(0,0,0,.25)",
          boxSizing: "border-box",
        }}
      >
        <button
          type="button"
          aria-label="Close course details"
          onClick={onClose}
          style={{
            float: "right",
            border: "none",
            background: t.surface,
            color: t.textSec,
            borderRadius: 999,
            padding: 8,
            cursor: "pointer",
          }}
        >
          <X size={17} />
        </button>
        {detailStack.length > 1 && (
          <button
            type="button"
            onClick={() =>
              setDetailStack((stack) => stack.slice(0, -1))
            }
            style={{
              border: "none",
              background: "transparent",
              color: t.accent,
              cursor: "pointer",
              padding: "0 0 10px",
            }}
          >
            ← Back to {detailStack.at(-2)}
          </button>
        )}
        <p style={{ color: t.accent, fontFamily: t.mono, margin: 0 }}>
          {activeCode}
        </p>
        <h2 style={{ margin: "6px 36px 16px 0" }}>
          {details?.expanded_title ||
            details?.title ||
            course.title ||
            "Course details"}
        </h2>
        {fromOlderTerm && (
          <p style={{ margin: "-8px 0 0", color: t.textMuted, fontSize: 11 }}>
            From the {termLabel(details.year, details.term)} listing
          </p>
        )}
        <section style={{ marginTop: 18 }}>
          <h3 style={{ margin: 0, fontSize: 11, letterSpacing: "0.08em" }}>ABOUT</h3>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: 13,
              lineHeight: 1.55,
              ...(aboutOpen
                ? {}
                : {
                    display: "-webkit-box",
                    WebkitLineClamp: 4,
                    WebkitBoxOrient: "vertical" as const,
                    overflow: "hidden",
                  }),
            }}
          >
            {detailsQuery.isLoading
              ? "Loading…"
              : details?.course_description || "No catalog description is available."}
          </p>
          {(details?.course_description?.length ?? 0) > 280 && (
            <button
              type="button"
              onClick={() => setAboutOpen((open) => !open)}
              style={{
                marginTop: 4,
                border: 0,
                padding: 0,
                background: "transparent",
                color: t.accent,
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              {aboutOpen ? "Show less" : "Show more"}
            </button>
          )}
        </section>
        {details?.core_codes?.length ? (
          <Section
            title="CORE CODES"
            text={details.core_codes.map((code) => `${code} (${coreCodeName(code)})`).join(", ")}
          />
        ) : null}
        <section style={{ marginTop: 18 }}>
          <h3 style={{ margin: 0, fontSize: 11, letterSpacing: "0.08em" }}>
            PREREQUISITES
          </h3>
          {eligible !== undefined && (
            <p
              role="status"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                margin: "8px 0 0",
                padding: "8px 10px",
                borderRadius: 10,
                background: eligible === false ? t.redBg : t.greenBg,
                color: eligible === false ? t.red : t.green,
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              {eligible === false ? <XCircle size={15} /> : <CheckCircle2 size={15} />}
              {eligible === false
                ? `Not yet: finish one option below before ${termLabel(semester.year, semester.term)}`
                : `You can take this in ${termLabel(semester.year, semester.term)}`}
            </p>
          )}
          {detailsQuery.isLoading ? (
            <p style={{ margin: "6px 0 0", fontSize: 13 }}>Loading…</p>
          ) : unknown ? (
            <p style={{ margin: "6px 0 0", fontSize: 13, color: t.textMuted }}>
              Unknown: this course has no recent offering on record.
            </p>
          ) : prerequisiteGroups.length === 0 ? (
            <p style={{ margin: "6px 0 0", fontSize: 13 }}>No listed prerequisites</p>
          ) : (
            <>
              {prerequisiteGroups.length > 1 && (
                <p style={{ margin: "6px 0 0", fontSize: 12, color: t.textMuted }}>
                  Any one of:
                </p>
              )}
              <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13, lineHeight: 1.55 }}>
                {prerequisiteGroups.map((alternative, index) => (
                  <li key={index}>
                    {alternative.map((anyOf, andIndex) => (
                      <span key={andIndex}>
                        {andIndex > 0 && ", and "}
                        {anyOf.map((code, orIndex) => (
                          <span key={code}>
                            {orIndex > 0 && " or "}
                            <button
                              type="button"
                              onClick={() => setDetailStack((stack) => [...stack, code])}
                              style={{
                                border: 0,
                                padding: 0,
                                background: "transparent",
                                color: t.accent,
                                cursor: "pointer",
                                fontFamily: t.mono,
                                fontSize: 13,
                              }}
                            >
                              {code}
                            </button>
                            {prerequisiteTitles[code] &&
                              ` ${formatCourseTitle(prerequisiteTitles[code])}`}
                            {credit.taken.has(code) ? (
                              <span style={{ color: t.green, fontWeight: 700 }}> ✓ taken</span>
                            ) : credit.plannedIn.has(code) ? (
                              <span style={{ color: t.blue, fontWeight: 700 }}>
                                {" "}planned {termLabel(
                                  credit.plannedIn.get(code)!.year,
                                  credit.plannedIn.get(code)!.term,
                                )}
                              </span>
                            ) : null}
                          </span>
                        ))}
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        {detailStack.length === 1 &&
          course.requirementTitles?.length ? (
            <Section
              title="REQUIREMENTS"
              text={course.requirementTitles.join(", ")}
            />
          ) : null}
        {detailStack.length === 1 && (
          <Section
            title="RECENT OFFERINGS"
            text={
              course.offeringNote ||
              "No recent offering history is available."
            }
          />
        )}
        {detailStack.length === 1 && (
          <footer
            data-testid="course-drawer-footer"
            style={{
              position: "sticky",
              bottom: -22,
              margin: "22px -22px -22px",
              padding: "16px 22px calc(18px + env(safe-area-inset-bottom))",
              display: "grid",
              gap: 10,
              background: t.bgRaised,
              borderTop: `1px solid ${t.border}`,
            }}
          >
            {existing ? (
              <>
                <p style={{ margin: 0, color: t.textMuted, fontSize: 12 }}>
                  Currently planned for{" "}
                  {termLabel(existing.year, existing.term)}
                </p>
                <select
                  aria-label="Move course to semester"
                  value={moveTarget}
                  onChange={(event) => setMoveTarget(event.target.value)}
                  style={{
                    minHeight: 42,
                    borderRadius: 10,
                    border: `1px solid ${t.border}`,
                    background: t.surface,
                    color: t.textPri,
                    padding: "0 10px",
                  }}
                >
                  {terms.map((term) => (
                    <option
                      key={`${term.year}:${term.term}`}
                      value={`${term.year}:${term.term}`}
                    >
                      {termLabel(term.year, term.term)}
                    </option>
                  ))}
                </select>
                <AtlasButton
                  t={t}
                  disabled={
                    saving ||
                    moveTarget === `${existing.year}:${existing.term}`
                  }
                  onClick={() => {
                    const [year, term] = moveTarget.split(":") as [
                      string,
                      Term,
                    ]
                    void replace("move", { year, term })
                  }}
                >
                  Move course
                </AtlasButton>
                <AtlasButton
                  t={t}
                  variant="danger"
                  disabled={saving}
                  onClick={() => void replace("remove")}
                >
                  Remove from plan
                </AtlasButton>
              </>
            ) : (
              <AtlasButton
                t={t}
                disabled={saving}
                onClick={() => void replace("add", semester)}
              >
                Add to {termLabel(semester.year, semester.term)}
              </AtlasButton>
            )}
          </footer>
        )}
      </aside>
    </div>,
    document.body,
  )
}

function Section({ title, text }: { title: string; text: string }) {
  return (
    <section style={{ marginTop: 18 }}>
      <h3
        style={{
          margin: 0,
          fontSize: 11,
          letterSpacing: "0.08em",
        }}
      >
        {title}
      </h3>
      <p style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.55 }}>
        {text}
      </p>
    </section>
  )
}

