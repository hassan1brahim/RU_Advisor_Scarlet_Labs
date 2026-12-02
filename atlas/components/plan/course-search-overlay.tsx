"use client"

import { useMemo, useRef, useState } from "react"
import { CheckCircle2, History, Plus, Search } from "lucide-react"

import { BottomSheet } from "@/atlas/components/ui/bottom-sheet"
import { CourseIdentity } from "@/atlas/components/ui/course-identity"
import { useDebouncedValue } from "@/atlas/hooks/use-debounced-value"
import {
  PLAN_SEARCH_MIN_LENGTH,
  usePlanCourseSearch,
  type DegreePlanCourse,
  type DegreePlanProgramRequirements,
  type PlanCourseSearchResult,
  type PlannedCourseInput,
} from "@/atlas/lib/api"
import { prereqCreditSet, prereqsMet } from "@/atlas/lib/prereqs"
import type { AppTheme } from "@/atlas/lib/theme"
import { TERM_LABEL, termLabel, termOrdinal } from "@/atlas/lib/terms"
import type { CompletedCourse, Term } from "@/atlas/lib/types"

type Semester = { year: string; term: Term }
type Scope = { degreeId: string; groupTitle: string } | null

export function CourseSearchOverlay({
  t,
  semester,
  campus,
  scope,
  plan,
  completed,
  requirements,
  saving,
  onClose,
  onReplace,
}: {
  t: AppTheme
  semester: Semester
  /** SIS campus code; with it, a published term searches only its own offerings. */
  campus?: string
  scope: Scope
  plan: DegreePlanCourse[]
  completed: CompletedCourse[]
  requirements: DegreePlanProgramRequirements[]
  saving: boolean
  onClose: () => void
  onReplace: (courses: PlannedCourseInput[]) => Promise<unknown>
}) {
  const [query, setQuery] = useState("")
  const searchInputRef = useRef<HTMLInputElement>(null)
  const debounced = useDebouncedValue(query, 250)
  const search = usePlanCourseSearch(
    debounced,
    campus ? { year: semester.year, term: semester.term, campus } : undefined,
  )
  const scopedPool = useMemo(() => {
    if (!scope) return null
    const group = requirements
      .find((program) => program.degree_id === scope.degreeId)
      ?.groups.find((item) => item.title === scope.groupTitle)
    return group
      ? new Map(
          group.sub_requirements
            .flatMap((sub) => sub.pool)
            .map((course) => [course.code, course]),
        )
      : new Map()
  }, [requirements, scope])
  const localOptions: PlanCourseSearchResult[] =
    query.trim().length < PLAN_SEARCH_MIN_LENGTH && scopedPool
      ? [...scopedPool.values()].map((course) => {
          const [subject, number] = course.code.split(":")
          return {
            code: course.code,
            subject,
            number,
            title: course.title,
            credits: null,
            level: null,
            offeredTerms: [],
            lastOffered: null,
            prerequisites: null,
          }
        })
      : []
  const results = (search.data ?? localOptions).filter(
    (course) => !scopedPool || scopedPool.has(course.code),
  )
  const plannedByCode = new Map(
    plan.map((course) => [`${course.subject}:${course.number}`, course]),
  )
  const available = prereqCreditSet(completed)
  const targetOrdinal = termOrdinal(semester.year, semester.term)
  for (const course of plan) {
    if (termOrdinal(course.year, course.term) < targetOrdinal) {
      available.add(`${course.subject}:${course.number}`)
    }
  }

  const add = async (course: PlanCourseSearchResult) => {
    const without = plan.filter(
      (item) => `${item.subject}:${item.number}` !== course.code,
    )
    await onReplace([
      ...without.map(({ subject, number, year, term }) => ({
        subject,
        number,
        year,
        term,
      })),
      {
        subject: course.subject,
        number: course.number,
        year: semester.year,
        term: semester.term,
      },
    ])
    onClose()
  }

  const termName = termLabel(semester.year, semester.term)
  const title = scope
    ? `Find ${scope.groupTitle} options for ${termName}`
    : `Add a course to ${termName}`
  return (
    <BottomSheet open title={title} onClose={onClose} t={t} desktopMaxWidth={680} initialFocusRef={searchInputRef}>
      <div style={{ padding: "0 18px 18px" }}>
        {/* Pinned while results scroll under it, so a long list never pushes
            the field out of reach on a phone. */}
        <div
          style={{
            position: "sticky",
            top: 0,
            zIndex: 1,
            margin: "0 -18px",
            padding: "14px 18px 10px",
            background: t.bgRaised,
          }}
        >
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: 44,
            border: `1px solid ${t.borderMed}`,
            borderRadius: 11,
            background: t.surface,
            padding: "0 12px",
          }}
        >
          <Search size={16} style={{ color: t.textMuted }} />
          <input
            ref={searchInputRef}
            aria-label="Search courses to add"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by code or title"
            style={{
              flex: 1,
              minWidth: 0,
              border: 0,
              outline: 0,
              background: "transparent",
              color: t.textPri,
              font: "inherit",
            }}
          />
        </label>
        </div>
        {query.trim().length > 0 &&
          query.trim().length < PLAN_SEARCH_MIN_LENGTH && (
            <p style={{ color: t.textMuted, fontSize: 12 }}>
              Enter at least {PLAN_SEARCH_MIN_LENGTH} characters.
            </p>
          )}
        <div style={{ display: "grid", gap: 9, marginTop: 4 }}>
          {results.map((course) => {
            const existing = plannedByCode.get(course.code)
            const requirement = requirementFor(
              course.code,
              requirements,
            )
            const met =
              course.prerequisites == null
                ? null
                : prereqsMet(course.prerequisites, available)
            const offered = course.offeredTerms
              .map((term) => TERM_LABEL[term as Term])
              .filter(Boolean)
            return (
              <article
                key={course.code}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  gap: 10,
                  padding: 12,
                  border: `1px solid ${t.border}`,
                  borderRadius: 12,
                  background: t.surface,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <CourseIdentity
                    t={t}
                    subject={course.subject}
                    number={course.number}
                    title={course.title}
                    credits={course.credits}
                    variant="row"
                  />
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 7,
                      marginTop: 8,
                      color: t.textMuted,
                      fontSize: 10,
                    }}
                  >
                    {requirement && (
                      <span>
                        <CheckCircle2
                          size={11}
                          style={{ verticalAlign: "middle" }}
                        />{" "}
                        Counts toward {requirement}
                      </span>
                    )}
                    {offered.length > 0 && (
                      <span>
                        <History
                          size={11}
                          style={{ verticalAlign: "middle" }}
                        />{" "}
                        Historically offered in {offered.join(" and ")}
                      </span>
                    )}
                    {met === true && <span>Prerequisites satisfied</span>}
                    {met === false && (
                      <span style={{ color: t.amber }}>
                        Review prerequisites
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={
                    saving ||
                    (existing?.year === semester.year &&
                      existing.term === semester.term)
                  }
                  onClick={() => void add(course)}
                  style={{
                    alignSelf: "center",
                    minHeight: 36,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    borderRadius: 999,
                    border: 0,
                    background: t.accent,
                    color: t.accentInk,
                    padding: "0 11px",
                    cursor: "pointer",
                    fontWeight: 800,
                    opacity:
                      existing?.year === semester.year &&
                      existing.term === semester.term
                        ? 0.55
                        : 1,
                  }}
                >
                  <Plus size={13} />
                  {existing
                    ? existing.year === semester.year &&
                      existing.term === semester.term
                      ? "Added"
                      : "Move here"
                    : `Add to ${TERM_LABEL[semester.term]}`}
                </button>
              </article>
            )
          })}
          {!search.isFetching &&
            query.trim().length >= PLAN_SEARCH_MIN_LENGTH &&
            results.length === 0 && (
              <p style={{ color: t.textMuted, fontSize: 12 }}>
                No matching course options found.
              </p>
            )}
        </div>
      </div>
    </BottomSheet>
  )
}

function requirementFor(
  code: string,
  requirements: DegreePlanProgramRequirements[],
): string | null {
  for (const program of requirements) {
    for (const group of program.groups) {
      if (
        group.sub_requirements.some((sub) =>
          sub.pool.some((course) => course.code === code),
        )
      ) {
        return group.title
      }
    }
  }
  return null
}
