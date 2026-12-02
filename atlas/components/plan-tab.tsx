"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle, CheckCircle2, ChevronLeft, Sparkles } from "lucide-react"
import { ChevronRight } from "lucide-react"

import { useChatState } from "@/atlas/components/advisor/chat-context"
import { ADVISOR_NAME } from "@/atlas/components/advisor/shared"
import { AddSemester } from "@/atlas/components/plan/add-semester"
import { ATLAS_PANEL_WIDTH, AtlasPlanPanel } from "@/atlas/components/plan/atlas-panel"
import { ChangeSemesterSheet } from "@/atlas/components/plan/change-semester-sheet"
import { CourseSearchOverlay } from "@/atlas/components/plan/course-search-overlay"
import {
  CourseDrawer,
  type DrawerCourse,
} from "@/atlas/components/plan/course-drawer"
import { MoveCourseSheet } from "@/atlas/components/plan/move-course-sheet"
import {
  RequirementsRail,
  type SelectedRequirement,
} from "@/atlas/components/plan/requirements-rail"
import { SemesterCard } from "@/atlas/components/plan/semester-card"
import { CourseIdentity } from "@/atlas/components/ui/course-identity"
import { SkeletonCards } from "@/atlas/components/ui/content-skeleton"
import { PageHeader } from "@/atlas/components/ui/page-header"
import { sisCampusFor } from "@/atlas/lib/campus"
import { useDark } from "@/atlas/hooks/use-dark"
import { useIsMobile } from "@/atlas/hooks/use-mobile"
import {
  useCompletedCourses,
  useDegreePlan,
  useReplaceDegreePlan,
  useSession,
  type DegreePlanCourse,
  type PlannedCourseInput,
} from "@/atlas/lib/api"
import {
  buildPlanTimeline,
  type PlanTimelineCourse,
  type PlanTimelineRow,
} from "@/atlas/lib/plan-timeline"
import { capture } from "@/atlas/lib/analytics"
import { capturePlanWrite } from "@/atlas/lib/plan-analytics"
import { isOptionalSession, visibleUpcomingTerms } from "@/atlas/lib/plan-semesters"
import { prereqCreditSet, prereqsMet } from "@/atlas/lib/prereqs"
import {
  PLANNING_HORIZON_TERMS,
  addTerms,
  currentTerm,
  termLabel,
  termOrdinal,
} from "@/atlas/lib/terms"
import type { CompletedCourse, Term } from "@/atlas/lib/types"

const PREVIEW_COMPLETED: CompletedCourse[] = [
  {
    subject: "198",
    number: "111",
    course_name: "Introduction to Computer Science",
    grade: "A",
    semester: "Fall 2025",
    counts_toward_audit: true,
    credits: 4,
  },
  {
    subject: "640",
    number: "152",
    course_name: "Calculus II",
    grade: "In Progress",
    semester: "Summer 2026",
    counts_toward_audit: null,
    credits: 4,
  },
]

const PREVIEW_PLAN: DegreePlanCourse[] = [
  {
    id: 1,
    subject: "198",
    number: "213",
    year: "2026",
    term: "fall",
    created_at: "",
    title: "SOFTWARE METHODOLOGY",
    credits: null,
  },
]

type Semester = { year: string; term: Term }
type SelectedCourse = {
  course: DrawerCourse
  semester: Semester
  existing: DegreePlanCourse
}
type SearchRequest = {
  semester: Semester
  scope: Exclude<SelectedRequirement, null>
    | null
}

export function PlanTab({ preview = false }: { preview?: boolean }) {
  const { t } = useDark()
  const isMobile = useIsMobile()
  const [selectedRequirement, setSelectedRequirement] =
    useState<SelectedRequirement>(null)
  const [searchRequest, setSearchRequest] =
    useState<SearchRequest | null>(null)
  const [mobileTermIndex, setMobileTermIndex] = useState(0)
  const [addedTerms, setAddedTerms] = usePersistedTerms("atlas.plan.addedTerms")
  const [hiddenTerms, setHiddenTerms] = usePersistedTerms("atlas.plan.hiddenTerms")
  const trackRef = useRef<HTMLDivElement>(null)
  // Set by the student's own wheel, drag, touch or key on the board.
  const userMovedBoard = useRef(false)
  const replacePlan = useReplaceDegreePlan()
  const completedQuery = useCompletedCourses(!preview)
  const planQuery = useDegreePlan(!preview)
  const { data: session } = useSession(!preview)
  const { planHandoff } = useChatState()
  const [atlasOpen, setAtlasOpen] = useState(false)
  const atlasAvailable = !preview && !!session
  // A plan request from the Advisor tab opens the panel, which sends it.
  useEffect(() => {
    if (planHandoff && atlasAvailable) setAtlasOpen(true)
  }, [planHandoff, atlasAvailable])
  const atlasDocked = atlasOpen && atlasAvailable && !isMobile

  const completed = preview ? PREVIEW_COMPLETED : (completedQuery.data ?? [])
  const planned = preview ? PREVIEW_PLAN : (planQuery.data?.courses ?? [])
  const requirements = planQuery.data?.requirements ?? []
  const planningStart = useMemo(() => currentTerm(), [])
  const horizon = useMemo(() => {
    const base = addTerms(
      planningStart.year,
      planningStart.term,
      PLANNING_HORIZON_TERMS,
    )
    // Stretch to the latest added semester, or one past the horizon never renders.
    return addedTerms.reduce(
      (latest, term) =>
        termOrdinal(term.year, term.term) > termOrdinal(latest.year, latest.term)
          ? term
          : latest,
      base,
    )
  }, [planningStart, addedTerms])
  const timeline = useMemo(
    () => buildPlanTimeline(completed, planned, horizon),
    [completed, planned, horizon],
  )
  const visibleUpcoming = useMemo(
    () =>
      visibleUpcomingTerms(timeline.upcoming, {
        added: addedTerms,
        hidden: hiddenTerms,
      }),
    [addedTerms, hiddenTerms, timeline.upcoming],
  )
  const loading = !preview && (completedQuery.isLoading || planQuery.isLoading)
  const hasError = !preview && (completedQuery.isError || planQuery.isError)

  // Past semesters sit to the left; the board opens on the current one and
  // stays anchored there through late data or layout changes (a history column
  // arriving after the first paint once shifted it by a column) until the
  // student moves it themselves.
  const anchorBoard = useCallback(() => {
    if (userMovedBoard.current || loading) return
    const track = trackRef.current
    const current = track?.querySelector<HTMLElement>('[data-plan-current="true"]')
    if (!track || !current) return
    track.scrollLeft +=
      current.getBoundingClientRect().left - track.getBoundingClientRect().left - 2
  }, [loading])
  useEffect(() => {
    anchorBoard()
  }, [
    anchorBoard,
    visibleUpcoming.length,
    timeline.completed.length,
    timeline.unknownCompleted.length,
  ])
  useEffect(() => {
    const track = trackRef.current
    if (!track || typeof ResizeObserver === "undefined") return
    const mutations = new MutationObserver(anchorBoard)
    mutations.observe(track, { childList: true, subtree: true })
    const resizes = new ResizeObserver(anchorBoard)
    resizes.observe(track)
    return () => {
      mutations.disconnect()
      resizes.disconnect()
    }
  }, [anchorBoard])
  useEffect(() => {
    if (!isMobile || !visibleUpcoming.length) return
    const currentIndex = visibleUpcoming.findIndex(
      (row) => row.kind === "current",
    )
    setMobileTermIndex((index) =>
      Math.min(
        visibleUpcoming.length - 1,
        index === 0 && currentIndex >= 0 ? currentIndex : index,
      ),
    )
  }, [isMobile, visibleUpcoming])
  const boardRows = isMobile
    ? visibleUpcoming.slice(mobileTermIndex, mobileTermIndex + 1)
    : visibleUpcoming

  const addTerm = (term: Semester) => {
    setHiddenTerms((current) => current.filter((item) => !sameTerm(item, term)))
    setAddedTerms((current) =>
      current.some((item) => sameTerm(item, term)) ? current : [...current, term],
    )
  }

  return (
    <main
      style={{
        minHeight: "100%",
        maxWidth: "100%",
        overflowX: "hidden",
        background: t.bg,
        color: t.textPri,
        padding: isMobile
          ? "24px 16px 96px"
          : `36px ${atlasDocked ? ATLAS_PANEL_WIDTH + 24 : 32}px 64px 32px`,
        boxSizing: "border-box",
        fontFamily: t.sans,
      }}
    >
      <PageHeader
        t={t}
        eyebrow="Degree plan"
        title="Build your academic plan."
        lede="Move courses between semesters while your degree requirements stay in view."
        isMobile={isMobile}
        right={
          atlasAvailable && !atlasOpen ? (
            <button
              type="button"
              onClick={() => {
                setAtlasOpen(true)
                capture("plan_atlas_opened", { source: "button" })
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                padding: "9px 14px",
                borderRadius: 999,
                border: `1px solid ${t.accent}`,
                background: t.accentBg,
                color: t.accentInk,
                fontSize: 13,
                fontWeight: 800,
                cursor: "pointer",
                fontFamily: t.sans,
              }}
            >
              <Sparkles size={15} /> Ask {ADVISOR_NAME}
            </button>
          ) : null
        }
      />
      {atlasAvailable && atlasOpen && (
        <AtlasPlanPanel
          onClose={() => setAtlasOpen(false)}
          isMobile={isMobile}
          t={t}
        />
      )}

      {loading ? (
        <SkeletonCards t={t} n={5} />
      ) : hasError ? (
        <div
          role="alert"
          style={{
            display: "flex",
            gap: 10,
            padding: 16,
            borderRadius: 16,
            border: `1px solid ${t.borderMed}`,
            background: t.surface,
            color: t.textSec,
          }}
        >
          <AlertTriangle size={20} style={{ color: t.amber }} />
          Your plan could not be loaded. Check your connection and try again.
        </div>
      ) : (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "1fr" : "340px minmax(0, 1fr)",
              gap: 18,
              alignItems: "start",
              minWidth: 0,
            }}
          >
            <RequirementsRail
              requirements={requirements}
              compact={isMobile}
              selected={selectedRequirement}
              onSelect={setSelectedRequirement}
              plannedTerms={
                new Map(
                  planned.map((course) => [
                    `${course.subject}:${course.number}`,
                    { year: course.year, term: course.term },
                  ]),
                )
              }
              addTargets={visibleUpcoming.map(({ year, term }) => ({ year, term }))}
              onAddCourse={async (code, target) => {
                const [subject, number] = code.split(":")
                const properties = {
                  code,
                  target_term: `${target.year}:${target.term}`,
                  source: "requirements_rail",
                }
                capturePlanWrite("add", "attempted", properties)
                try {
                  // Already planned elsewhere: this moves it.
                  await replacePlan.mutateAsync([
                    ...planned
                      .filter((course) => `${course.subject}:${course.number}` !== code)
                      .map(({ subject, number, year, term }) => ({ subject, number, year, term })),
                    { subject, number, ...target },
                  ])
                  capturePlanWrite("add", "succeeded", properties)
                } catch {
                  capturePlanWrite("add", "failed", properties)
                }
              }}
              onFindOptions={(degreeId, groupTitle) => {
                const destination =
                  visibleUpcoming.find((row) => row.kind === "current") ??
                  visibleUpcoming[0]
                if (!destination) return
                const scope = { degreeId, groupTitle }
                setSelectedRequirement(scope)
                setSearchRequest({
                  semester: {
                    year: destination.year,
                    term: destination.term,
                  },
                  scope,
                })
              }}
              t={t}
            />
            <section aria-label="Semester planning board" style={{ minWidth: 0 }}>
              {isMobile && boardRows[0] && (
                <nav
                  aria-label="Choose semester"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "40px 1fr 40px",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <button
                    type="button"
                    aria-label="Previous semester"
                    disabled={mobileTermIndex === 0}
                    onClick={() =>
                      setMobileTermIndex((index) => Math.max(0, index - 1))
                    }
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <strong style={{ textAlign: "center", fontSize: 13 }}>
                    {termLabel(boardRows[0].year, boardRows[0].term)}
                  </strong>
                  <button
                    type="button"
                    aria-label="Next semester"
                    disabled={mobileTermIndex >= visibleUpcoming.length - 1}
                    onClick={() =>
                      setMobileTermIndex((index) =>
                        Math.min(visibleUpcoming.length - 1, index + 1),
                      )
                    }
                  >
                    <ChevronRight size={17} />
                  </button>
                </nav>
              )}
              <style>{`.plan-board-track > * { scroll-snap-align: start; }`}</style>
              <div
                ref={trackRef}
                data-testid="semester-board-track"
                className="plan-board-track"
                onWheel={() => (userMovedBoard.current = true)}
                onPointerDown={() => (userMovedBoard.current = true)}
                onTouchStart={() => (userMovedBoard.current = true)}
                onKeyDown={() => (userMovedBoard.current = true)}
                style={{
                  display: "flex",
                  gap: 14,
                  alignItems: "stretch",
                  width: "100%",
                  maxWidth: "100%",
                  overflowX: "auto",
                  overscrollBehaviorX: "contain",
                  padding: "2px 2px 18px",
                  scrollPaddingInline: 2,
                  // Scrolling settles on a column edge, never mid-card.
                  scrollSnapType: "x proximity",
                }}
              >
                {!isMobile && (
                  <HistoryColumns
                    rows={timeline.completed}
                    unknown={timeline.unknownCompleted}
                    t={t}
                  />
                )}
                <UpcomingBoard
                  rows={boardRows}
                  moveTerms={visibleUpcoming.map(({ year, term }) => ({
                    year,
                    term,
                  }))}
                  t={t}
                  isMobile={isMobile}
                  plan={planned}
                  completed={completed}
                  saving={replacePlan.isPending}
                  addedTerms={addedTerms}
                  highlightedRequirement={selectedRequirement?.groupTitle}
                  onSearch={(semester) =>
                    setSearchRequest({ semester, scope: null })
                  }
                  onReplace={(courses) => replacePlan.mutateAsync(courses)}
                  onRemoveSemester={(term) => {
                    setAddedTerms((current) =>
                      current.filter((item) => !sameTerm(item, term)),
                    )
                    setHiddenTerms((current) =>
                      current.some((item) => sameTerm(item, term))
                        ? current
                        : [...current, term],
                    )
                  }}
                />
                {!isMobile && (
                  <AddSemester
                    t={t}
                    now={planningStart}
                    visible={visibleUpcoming}
                    onAdd={addTerm}
                  />
                )}
              </div>
              {isMobile && (
                <div style={{ marginTop: 12 }}>
                  <AddSemester
                    t={t}
                    now={planningStart}
                    visible={visibleUpcoming}
                    onAdd={addTerm}
                  />
                </div>
              )}
            </section>
          </div>
          {searchRequest && (
            <CourseSearchOverlay
              t={t}
              semester={searchRequest.semester}
              campus={sisCampusFor(session?.homeCampus)}
              scope={searchRequest.scope}
              plan={planned}
              completed={completed}
              requirements={requirements}
              saving={replacePlan.isPending}
              onClose={() => setSearchRequest(null)}
              onReplace={(courses) => replacePlan.mutateAsync(courses)}
            />
          )}
        </>
      )}
    </main>
  )
}

/** Completed semesters, always shown to the left of the current one. */
function HistoryColumns({
  rows,
  unknown,
  t,
}: {
  rows: PlanTimelineRow[]
  unknown: PlanTimelineCourse[]
  t: ReturnType<typeof useDark>["t"]
}) {
  return (
    <>
      {unknown.length > 0 && (
        <CompletedColumn label="Completed, term unknown" courses={unknown} t={t} />
      )}
      {rows.map((row) => (
        <div key={`${row.year}:${row.term}`} style={{ width: 300, minWidth: 300 }}>
          <SemesterCard
            t={t}
            row={row}
            planned={[]}
            readOnly
            onOpen={() => undefined}
            onMove={() => undefined}
            onRemove={() => undefined}
            onClear={() => undefined}
            onDropCourse={() => undefined}
          />
        </div>
      ))}
    </>
  )
}

function CompletedColumn({
  label,
  courses,
  t,
}: {
  label: string
  courses: PlanTimelineCourse[]
  t: ReturnType<typeof useDark>["t"]
}) {
  return (
    <article
      aria-label={`${label}, completed`}
      style={{
        width: 268,
        minWidth: 268,
        padding: 16,
        border: `1px solid ${t.border}`,
        borderRadius: 18,
        background: t.surface,
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        <CheckCircle2 size={16} style={{ color: t.green }} />
        <strong>{label}</strong>
      </div>
      <p
        style={{
          margin: "5px 0 14px 23px",
          color: t.textMuted,
          fontSize: 12,
        }}
      >
        Completed · {courses.length}{" "}
        {courses.length === 1 ? "course" : "courses"}
      </p>
      <div style={{ display: "grid", gap: 8 }}>
        {courses.map((course) => (
          <div
            key={`${course.source}:${course.code}`}
            style={{
              padding: 10,
              border: `1px solid ${t.border}`,
              borderRadius: 12,
              background: t.bg,
            }}
          >
            <CourseIdentity
              t={t}
              subject={course.code}
              title={course.title}
              credits={course.credits}
              variant="row"
            />
          </div>
        ))}
      </div>
    </article>
  )
}

function UpcomingBoard({
  rows,
  moveTerms,
  t,
  isMobile,
  plan,
  completed,
  saving,
  addedTerms,
  highlightedRequirement,
  onSearch,
  onReplace,
  onRemoveSemester,
}: {
  rows: PlanTimelineRow[]
  moveTerms: Semester[]
  t: ReturnType<typeof useDark>["t"]
  isMobile: boolean
  plan: DegreePlanCourse[]
  completed: CompletedCourse[]
  saving: boolean
  addedTerms: Semester[]
  highlightedRequirement?: string
  onSearch: (semester: Semester) => void
  onReplace: (courses: PlannedCourseInput[]) => Promise<unknown>
  onRemoveSemester: (term: Semester) => void
}) {
  const [moving, setMoving] = useState<DegreePlanCourse | null>(null)
  const [changing, setChanging] = useState<PlanTimelineRow | null>(null)
  const [draggingCode, setDraggingCode] = useState<string | null>(null)
  const [dragOverTerm, setDragOverTerm] = useState<string | null>(null)
  const [selected, setSelected] = useState<SelectedCourse | null>(null)
  const [dropWarnings, setDropWarnings] = useState<
    Record<string, string | null>
  >({})
  const inputs = (courses: DegreePlanCourse[]): PlannedCourseInput[] =>
    courses.map(({ subject, number, year, term }) => ({
      subject,
      number,
      year,
      term,
    }))
  const draggingCourse = plan.find(
    (course) => `${course.subject}:${course.number}` === draggingCode,
  )
  const clearDrag = () => {
    setDraggingCode(null)
    setDragOverTerm(null)
  }

  return (
    <>
      {rows.map((row) => (
        <div
          key={`${row.year}:${row.term}`}
          data-plan-current={row.kind === "current" ? "true" : undefined}
          style={{ width: 300, minWidth: 300 }}
        >
          <SemesterCard
            t={t}
            row={row}
            planned={plan
              .filter(
                (course) =>
                  course.year === row.year && course.term === row.term,
              )
              .map((course) => {
                const code = `${course.subject}:${course.number}`
                return code in dropWarnings
                  ? {
                      ...course,
                      prerequisite_warning: dropWarnings[code],
                    }
                  : course
              })}
            highlightedRequirement={highlightedRequirement}
            onOpen={() =>
              onSearch({ year: row.year, term: row.term })
            }
            onInspect={(course) =>
              setSelected({
                semester: { year: row.year, term: row.term },
                existing: course,
                course: {
                  code: `${course.subject}:${course.number}`,
                  title: course.title ?? null,
                  credits: course.credits ?? null,
                  requirementTitles: course.requirements?.map(
                    (requirement) => requirement.group_title,
                  ),
                  offeringNote: course.offering_note,
                  prerequisiteWarning: course.prerequisite_warning,
                },
              })
            }
            onMove={setMoving}
            onChangeTerm={() => setChanging(row)}
            onRemove={(course) =>
              void onReplace(
                inputs(
                  plan.filter(
                    (item) =>
                      item.subject !== course.subject ||
                      item.number !== course.number,
                  ),
                ),
              )
            }
            onClear={() =>
              void onReplace(
                inputs(
                  plan.filter(
                    (course) =>
                      course.year !== row.year || course.term !== row.term,
                  ),
                ),
              )
            }
            onDropCourse={(code) => {
              const course = plan.find(
                (item) => `${item.subject}:${item.number}` === code,
              )
              if (!course) return
              const available = prereqCreditSet(completed)
              const targetOrdinal = termOrdinal(row.year, row.term)
              for (const item of plan) {
                if (
                  `${item.subject}:${item.number}` !== code &&
                  termOrdinal(item.year, item.term) < targetOrdinal
                ) {
                  available.add(`${item.subject}:${item.number}`)
                }
              }
              const met = prereqsMet(course.prerequisites, available)
              setDropWarnings((warnings) => ({
                ...warnings,
                [code]:
                  met === false
                    ? `Prerequisites may not be completed before ${termLabel(
                        row.year,
                        row.term,
                      )}. Review them before registering.`
                    : null,
              }))
              void onReplace(
                inputs(
                  plan.map((item) =>
                    `${item.subject}:${item.number}` === code
                      ? { ...item, year: row.year, term: row.term }
                      : item,
                  ),
                ),
              )
              clearDrag()
            }}
            draggingCourse={draggingCourse}
            dropActive={dragOverTerm === `${row.year}:${row.term}`}
            onCourseDragStart={setDraggingCode}
            onDragOverColumn={() =>
              setDragOverTerm(`${row.year}:${row.term}`)
            }
            onDragLeaveColumn={() =>
              setDragOverTerm((current) =>
                current === `${row.year}:${row.term}` ? null : current,
              )
            }
            onDragEnd={clearDrag}
            onDeleteSemester={
              // Any future term can go; the current term never can.
              row.kind !== "current" &&
              (termOrdinal(row.year, row.term) >
                termOrdinal(currentTerm().year, currentTerm().term) ||
                (row.kind === "empty" && isOptionalSession(row.term)))
                ? () => {
                    void onReplace(
                      inputs(
                        plan.filter(
                          (course) =>
                            course.year !== row.year ||
                            course.term !== row.term,
                        ),
                      ),
                    )
                    onRemoveSemester({ year: row.year, term: row.term })
                  }
                : undefined
            }
          />
        </div>
      ))}
      {moving && (
        <MoveCourseSheet
          t={t}
          code={`${moving.subject}:${moving.number}`}
          current={{ year: moving.year, term: moving.term }}
          terms={moveTerms}
          saving={saving}
          onClose={() => setMoving(null)}
          onMove={async (target) => {
            await onReplace(
              inputs(
                plan.map((course) =>
                  course.subject === moving.subject &&
                  course.number === moving.number
                    ? { ...course, ...target }
                    : course,
                ),
              ),
            )
            setMoving(null)
          }}
        />
      )}
      {changing && (
        <ChangeSemesterSheet
          t={t}
          semester={{ year: changing.year, term: changing.term }}
          terms={moveTerms}
          courseCount={
            plan.filter(
              (course) =>
                course.year === changing.year &&
                course.term === changing.term,
            ).length
          }
          saving={saving}
          onClose={() => setChanging(null)}
          onMove={async (target) => {
            await onReplace(
              inputs(
                plan.map((course) =>
                  course.year === changing.year &&
                  course.term === changing.term
                    ? { ...course, ...target }
                    : course,
                ),
              ),
            )
            setChanging(null)
          }}
        />
      )}
      {selected && (
        <CourseDrawer
          t={t}
          isMobile={isMobile}
          course={selected.course}
          semester={selected.semester}
          terms={moveTerms}
          plan={plan}
          completed={completed}
          existing={selected.existing}
          saving={saving}
          onClose={() => setSelected(null)}
          onReplace={onReplace}
        />
      )}
    </>
  )
}

function sameTerm(a: Semester, b: Semester): boolean {
  return a.year === b.year && a.term === b.term
}

/** Semester list kept in this browser. Loaded after mount to avoid a hydration mismatch. */
function usePersistedTerms(
  key: string,
): [Semester[], React.Dispatch<React.SetStateAction<Semester[]>>] {
  const [terms, setTerms] = useState<Semester[]>([])
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key)
      const parsed: unknown = raw ? JSON.parse(raw) : []
      if (Array.isArray(parsed)) {
        setTerms(
          parsed.filter(
            (item): item is Semester =>
              typeof item?.year === "string" && typeof item?.term === "string",
          ),
        )
      }
    } catch {
      // Storage blocked or corrupt: start empty.
    }
    setLoaded(true)
  }, [key])
  // Saves only after the load lands, so the initial [] never overwrites it.
  useEffect(() => {
    if (!loaded) return
    try {
      window.localStorage.setItem(key, JSON.stringify(terms))
    } catch {
      // Best effort only.
    }
  }, [key, loaded, terms])
  return [terms, setTerms]
}
