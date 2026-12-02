"use client"

import { useState } from "react"
import * as Popover from "@radix-ui/react-popover"
import { AlertTriangle, ChevronDown, GraduationCap, Plus, Search } from "lucide-react"

import type {
  DegreePlanProgramRequirements,
  DegreePlanSubRequirement,
} from "@/atlas/lib/api"
import { formatCourseTitle } from "@/atlas/lib/course-format"
import {
  groupProgressPercent,
  overallProgressPercent,
  programProgressPercent,
  subRequirementProgress,
} from "@/atlas/lib/plan-requirements"
import type { AppTheme } from "@/atlas/lib/theme"
import { termLabel } from "@/atlas/lib/terms"
import type { Term } from "@/atlas/lib/types"

type Semester = { year: string; term: Term }

export type SelectedRequirement = {
  degreeId: string
  groupTitle: string
} | null

export function RequirementsRail({
  t,
  requirements,
  selected,
  compact = false,
  plannedTerms = new Map(),
  addTargets = [],
  onSelect,
  onFindOptions,
  onAddCourse,
}: {
  t: AppTheme
  requirements: DegreePlanProgramRequirements[]
  selected: SelectedRequirement
  compact?: boolean
  /** Planned course code → the semester it's planned in. */
  plannedTerms?: Map<string, Semester>
  /** Semesters a course can be added to from a requirement list. */
  addTargets?: Semester[]
  onSelect: (requirement: SelectedRequirement) => void
  onFindOptions: (degreeId: string, groupTitle: string) => void
  onAddCourse?: (code: string, semester: Semester) => void
}) {
  const [open, setOpen] = useState(false)
  const showDetails = !compact || open
  const overall = overallProgressPercent(requirements)
  return (
    <aside
      aria-label="Degree requirements"
      style={{
        position: compact ? "relative" : "sticky",
        top: 0,
        maxHeight: "calc(100vh - 132px)",
        overflowY: "auto",
        padding: 16,
        border: `1px solid ${t.border}`,
        borderRadius: 18,
        background: t.surface,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <h2
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            margin: 0,
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          <GraduationCap size={16} style={{ color: t.accent }} />
          Requirements
        </h2>
        {compact && requirements.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              border: 0,
              background: "transparent",
              color: t.textSec,
              padding: 0,
              cursor: "pointer",
              fontSize: 11,
              fontWeight: 800,
            }}
          >
            {overall.percent}% · {open ? "Hide" : "Show"} details
            <ChevronDown
              size={13}
              style={{ transform: open ? "rotate(180deg)" : undefined }}
            />
          </button>
        )}
      </div>
      {!requirements.length ? (
        <p style={{ margin: "10px 0 0", color: t.textMuted, fontSize: 12 }}>
          Requirement progress will appear when a degree is declared.
        </p>
      ) : showDetails ? (
        requirements.map((program) => {
          const progress = programProgressPercent(program)
          return (
            <section
              key={program.degree_id}
              style={{ marginTop: 16 }}
              aria-label={`${program.name} requirement progress`}
            >
              <strong style={{ display: "block", fontSize: 13 }}>
                {program.name}
              </strong>
              <ProgressBar
                t={t}
                percent={progress.percent}
                label={`${progress.percent}%`}
              />
              {progress.incomplete && (
                <p
                  style={{
                    display: "flex",
                    gap: 5,
                    margin: "7px 0 0",
                    color: t.textMuted,
                    fontSize: 10,
                    lineHeight: 1.4,
                  }}
                >
                  <AlertTriangle size={12} style={{ flexShrink: 0 }} />
                  Some course pools are incomplete.
                </p>
              )}
              <div style={{ display: "grid", gap: 7, marginTop: 12 }}>
                {program.groups.map((group) => {
                  const groupProgress = groupProgressPercent(group)
                  const tone = progressTone(t, groupProgress.percent)
                  const active =
                    selected?.degreeId === program.degree_id &&
                    selected.groupTitle === group.title
                  return (
                    <div
                      key={group.id}
                      style={{
                        borderRadius: 11,
                        border: `1px solid ${
                          active ? t.amber : t.border
                        }`,
                        borderLeft: `4px solid ${active ? t.amber : tone}`,
                        background: active ? t.amberBg : t.bg,
                        padding: 9,
                      }}
                    >
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onSelect(
                            active
                              ? null
                              : {
                                  degreeId: program.degree_id,
                                  groupTitle: group.title,
                                },
                          )
                        }
                        style={{
                          width: "100%",
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 8,
                          border: 0,
                          background: "transparent",
                          color: t.textPri,
                          padding: 0,
                          textAlign: "left",
                          cursor: "pointer",
                          fontSize: 11,
                          fontWeight: 750,
                        }}
                      >
                        <span>{group.title}</span>
                        <span style={{ color: groupProgress.percent > 0 ? tone : t.textMuted }}>
                          {groupProgress.percent}%
                        </span>
                      </button>
                      <div style={{ display: "grid", gap: 2, marginTop: 7 }}>
                        {group.sub_requirements.map((sub) => (
                          <SubRequirementRow
                            key={sub.id}
                            t={t}
                            sub={sub}
                            ambiguous={
                              sub.title === group.title &&
                              group.sub_requirements.filter(
                                (other) => other.title === group.title,
                              ).length > 1
                            }
                            plannedTerms={plannedTerms}
                            addTargets={addTargets}
                            onAddCourse={onAddCourse}
                          />
                        ))}
                      </div>
                      {active && (
                        <button
                          type="button"
                          onClick={() =>
                            onFindOptions(program.degree_id, group.title)
                          }
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            marginTop: 9,
                            border: 0,
                            background: "transparent",
                            color: t.amber,
                            padding: 0,
                            cursor: "pointer",
                            fontSize: 10,
                            fontWeight: 800,
                          }}
                        >
                          <Search size={11} /> Find options
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })
      ) : (
        <ProgressBar
          t={t}
          percent={overall.percent}
          label={`${overall.percent}%`}
        />
      )}
      {requirements.length > 0 && showDetails && <Legend t={t} />}
    </aside>
  )
}

/**
 * One requirement line that opens into its course list. DN often gives every
 * line of a pick-one group the group's own title (six "Physics or Chemistry
 * Courses"); those are named "<first course> and N more" instead.
 */
function SubRequirementRow({
  t,
  sub,
  ambiguous,
  plannedTerms,
  addTargets,
  onAddCourse,
}: {
  t: AppTheme
  sub: DegreePlanSubRequirement
  /** Shares the group's title with a sibling, so the title alone can't tell them apart. */
  ambiguous: boolean
  plannedTerms: Map<string, Semester>
  addTargets: Semester[]
  onAddCourse?: (code: string, semester: Semester) => void
}) {
  const [open, setOpen] = useState(false)
  const progress = subRequirementProgress(sub)
  const first = sub.pool[0]?.title
  const others = sub.pool_total - 1
  const label =
    sub.set_label ||
    (ambiguous && first
      ? `${formatCourseTitle(first)}${others > 0 ? ` and ${others} more` : ""}`
      : sub.title)
  const done = new Set(sub.fulfilled_by.map((course) => course.code))
  const current = new Set(sub.current_by.map((course) => course.code))
  const hidden = sub.pool_total - sub.pool.length
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        style={{
          width: "100%",
          display: "grid",
          gridTemplateColumns: "12px minmax(0, 1fr) auto",
          alignItems: "start",
          gap: 5,
          border: 0,
          padding: "3px 0",
          background: "transparent",
          color: t.textMuted,
          cursor: "pointer",
          textAlign: "left",
          fontSize: 10,
        }}
      >
        <ChevronDown
          size={12}
          style={{ marginTop: 1, transform: open ? undefined : "rotate(-90deg)" }}
        />
        <span>
          {label}
          {sub.pool_incomplete && (
            <span style={{ display: "block", color: t.amber }}>Course list incomplete</span>
          )}
        </span>
        <span style={{ whiteSpace: "nowrap" }}>
          {progress.projected}/{progress.required} {sub.unit}
          {progress.required === 1 ? "" : "s"}
        </span>
      </button>
      {open && (
        <ul style={{ listStyle: "none", margin: "4px 0 6px", padding: "0 0 0 17px", display: "grid", gap: 4 }}>
          {sub.pool.map((course) => {
            const planned = plannedTerms.get(course.code)
            return (
              <li
                key={course.code}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) auto",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 10,
                  color: t.textSec,
                }}
              >
                <span style={{ minWidth: 0, opacity: course.offered === false ? 0.7 : 1 }}>
                  <span style={{ fontFamily: t.mono, color: t.textPri }}>{course.code}</span>{" "}
                  {formatCourseTitle(course.title)}
                  {course.offered === false && (
                    <span style={{ display: "block", color: t.textMuted, fontStyle: "italic" }}>
                      Not offered recently
                    </span>
                  )}
                </span>
                {done.has(course.code) ? (
                  <span style={{ color: t.green, fontWeight: 800 }}>✓ Taken</span>
                ) : current.has(course.code) ? (
                  <span style={{ color: t.amber, fontWeight: 800 }}>In progress</span>
                ) : planned ? (
                  <span style={{ color: t.blue, fontWeight: 800, whiteSpace: "nowrap" }}>
                    {termLabel(planned.year, planned.term)}
                  </span>
                ) : onAddCourse && addTargets.length > 0 ? (
                  <AddToSemester
                    t={t}
                    code={course.code}
                    muted={course.offered === false}
                    targets={addTargets}
                    onAdd={(semester) => onAddCourse(course.code, semester)}
                  />
                ) : null}
              </li>
            )
          })}
          {hidden > 0 && (
            <li style={{ fontSize: 10, color: t.textMuted }}>
              +{hidden} more not listed. Use Find options to search them.
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

function AddToSemester({
  t,
  code,
  muted = false,
  targets,
  onAdd,
}: {
  t: AppTheme
  code: string
  /** Grayed for a course with no recent offering; still usable. */
  muted?: boolean
  targets: Semester[]
  onAdd: (semester: Semester) => void
}) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Add ${code} to a semester`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 3,
            border: `1px solid ${t.borderMed}`,
            borderRadius: 999,
            background: "transparent",
            color: muted ? t.textMuted : t.accent,
            padding: "2px 7px",
            cursor: "pointer",
            fontSize: 10,
            fontWeight: 800,
          }}
        >
          <Plus size={10} /> Add
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="right"
          align="start"
          sideOffset={6}
          style={{
            zIndex: 180,
            minWidth: 160,
            padding: 5,
            borderRadius: 10,
            border: `1px solid ${t.borderMed}`,
            background: t.bgRaised,
            color: t.textPri,
            boxShadow: "0 16px 36px rgba(0,0,0,0.22)",
          }}
        >
          <p style={{ margin: "4px 8px 6px", fontSize: 11, color: t.textMuted }}>Add {code} to</p>
          {targets.map((semester) => (
            <Popover.Close asChild key={`${semester.year}:${semester.term}`}>
              <button
                type="button"
                onClick={() => onAdd(semester)}
                style={{
                  width: "100%",
                  minHeight: 34,
                  display: "flex",
                  alignItems: "center",
                  padding: "0 8px",
                  border: 0,
                  borderRadius: 7,
                  background: "transparent",
                  color: "inherit",
                  cursor: "pointer",
                  fontSize: 13,
                }}
              >
                {termLabel(semester.year, semester.term)}
              </button>
            </Popover.Close>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** Green complete, amber partway, gray not started. */
function progressTone(t: AppTheme, percent: number): string {
  if (percent >= 100) return t.green
  if (percent > 0) return t.amber
  return t.borderMed
}

function Legend({ t }: { t: AppTheme }) {
  const items: [string, string][] = [
    ["Done", t.green],
    ["In progress", t.amber],
    ["Planned", t.blue],
    ["Prereq issue", t.red],
  ]
  return (
    <div
      aria-label="Color legend"
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "6px 12px",
        marginTop: 14,
        paddingTop: 12,
        borderTop: `1px solid ${t.border}`,
      }}
    >
      {items.map(([label, color]) => (
        <span
          key={label}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            color: t.textSec,
            fontSize: 10,
            fontWeight: 700,
            whiteSpace: "nowrap",
          }}
        >
          <span style={{ width: 8, height: 8, borderRadius: 999, background: color }} />
          {label}
        </span>
      ))}
    </div>
  )
}

function ProgressBar({
  t,
  percent,
  label,
}: {
  t: AppTheme
  percent: number
  label: string
}) {
  return (
    <div
      aria-label={`${label} complete`}
      style={{
        display: "grid",
        gridTemplateColumns: "1fr auto",
        gap: 8,
        alignItems: "center",
        marginTop: 8,
      }}
    >
      <span
        style={{
          height: 6,
          overflow: "hidden",
          borderRadius: 999,
          background: t.progressTrack,
        }}
      >
        <span
          style={{
            display: "block",
            width: `${Math.min(100, Math.max(0, percent))}%`,
            height: "100%",
            borderRadius: 999,
            background: percent >= 100 ? t.green : t.accent,
          }}
        />
      </span>
      <span style={{ color: t.textMuted, fontSize: 10, fontWeight: 800 }}>
        {label}
      </span>
    </div>
  )
}
