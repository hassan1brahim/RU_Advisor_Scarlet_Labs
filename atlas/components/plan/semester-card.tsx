"use client"

import { useState } from "react"
import * as Popover from "@radix-ui/react-popover"
import {
  CheckCircle2,
  CircleDashed,
  Clock3,
  MoreHorizontal,
  Plus,
  X,
} from "lucide-react"

import { PlannedCourseCard } from "@/atlas/components/plan/planned-course-card"
import { CourseIdentity } from "@/atlas/components/ui/course-identity"
import { StatusBadge } from "@/atlas/components/ui/atlas-controls"
import type { DegreePlanCourse } from "@/atlas/lib/api"
import { termCredits } from "@/atlas/lib/plan-semesters"
import type { PlanTimelineRow } from "@/atlas/lib/plan-timeline"
import type { AppTheme } from "@/atlas/lib/theme"
import { termLabel } from "@/atlas/lib/terms"

export function SemesterCard({
  t,
  row,
  planned,
  highlightedRequirement,
  onOpen,
  onInspect,
  onMove,
  onRemove,
  onClear,
  onChangeTerm,
  onDropCourse,
  onDeleteSemester,
  draggingCourse,
  dropActive = false,
  onCourseDragStart,
  onDragOverColumn,
  onDragLeaveColumn,
  onDragEnd,
  readOnly = false,
}: {
  t: AppTheme
  row: PlanTimelineRow
  planned: DegreePlanCourse[]
  highlightedRequirement?: string
  onOpen: () => void
  onInspect?: (course: DegreePlanCourse) => void
  onMove: (course: DegreePlanCourse) => void
  onRemove: (course: DegreePlanCourse) => void
  onClear: () => void
  onChangeTerm?: () => void
  onDropCourse: (code: string) => void
  onDeleteSemester?: () => void
  draggingCourse?: DegreePlanCourse
  dropActive?: boolean
  onCourseDragStart?: (code: string) => void
  onDragOverColumn?: () => void
  onDragLeaveColumn?: () => void
  onDragEnd?: () => void
  readOnly?: boolean
}) {
  const credits = termCredits(row)
  const current = row.kind === "current"
  const completed = row.kind === "completed"
  const workload = workloadFor(credits.total)
  const statusColor = completed ? t.green : current ? t.amber : t.blue
  // The menu only exists for actions the Add course button can't do.
  const hasMenu = !readOnly && planned.length > 0
  const canRemove = !readOnly && Boolean(onDeleteSemester)
  const [hovered, setHovered] = useState(false)
  // A semester holding courses takes two clicks to remove; an empty one, one.
  const [armed, setArmed] = useState(false)
  const showRemove = canRemove && (hovered || armed)
  const plannedByCode = new Map(
    planned.map((course) => [
      `${course.subject}:${course.number}`,
      course,
    ]),
  )
  return (
    <article
      aria-label={`${termLabel(row.year, row.term)}, ${
        completed ? "completed" : current ? "current" : "planned"
      }`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false)
        setArmed(false)
      }}
      onFocus={() => setHovered(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setHovered(false)
          setArmed(false)
        }
      }}
      onDragOver={(event) => {
        if (readOnly) return
        if (event.dataTransfer.types.includes("text/plain")) {
          event.preventDefault()
          event.dataTransfer.dropEffect = "move"
          onDragOverColumn?.()
        }
      }}
      onDragLeave={(event) => {
        if (
          !readOnly &&
          !event.currentTarget.contains(event.relatedTarget as Node | null)
        ) {
          onDragLeaveColumn?.()
        }
      }}
      onDrop={(event) => {
        if (readOnly) return
        event.preventDefault()
        const code = event.dataTransfer.getData("text/plain")
        if (code) onDropCourse(code)
        onDragEnd?.()
      }}
      style={{
        position: "relative",
        width: "100%",
        minHeight: 320,
        boxSizing: "border-box",
        padding: 16,
        borderRadius: 18,
        border: `1px solid ${current ? t.borderMed : t.border}`,
        borderTop: `4px solid ${statusColor}`,
        background: t.surface,
        boxShadow: draggingCourse
          ? dropActive
            ? `0 0 0 2px ${t.amber}, ${t.shadowCard}`
            : `0 0 0 1px ${t.borderMed}`
          : current
            ? t.shadowCard
            : "none",
        transition: "box-shadow .15s ease, transform .15s ease",
        transform: dropActive ? "translateY(-2px)" : undefined,
      }}
    >
      <div style={{ marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {completed ? (
            <CheckCircle2 size={17} style={{ color: t.green, flexShrink: 0 }} />
          ) : current ? (
            <Clock3 size={17} style={{ color: t.amber, flexShrink: 0 }} />
          ) : (
            <CircleDashed size={17} style={{ color: t.blue, flexShrink: 0 }} />
          )}
          <strong style={{ whiteSpace: "nowrap" }}>
            {termLabel(row.year, row.term)}
          </strong>
          {current && (
            <StatusBadge t={t} tone="info">
              Current
            </StatusBadge>
          )}
          {completed && (
            <StatusBadge t={t} tone="success">
              Completed
            </StatusBadge>
          )}
          {!completed && !current && (
            <StatusBadge t={t} tone="planned">
              Planned
            </StatusBadge>
          )}
          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 4,
              flexShrink: 0,
            }}
          >
          {hasMenu && (
            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label={`More actions for ${termLabel(row.year, row.term)}`}
                  style={{
                    width: 32,
                    height: 32,
                    flexShrink: 0,
                    display: "grid",
                    placeItems: "center",
                    borderRadius: 999,
                    border: `1px solid ${t.border}`,
                    background: t.bg,
                    color: t.textSec,
                    cursor: "pointer",
                  }}
                >
                  <MoreHorizontal size={16} />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  sideOffset={6}
                  align="end"
                  style={{
                    zIndex: 180,
                    minWidth: 190,
                    padding: 5,
                    borderRadius: 10,
                    border: `1px solid ${t.borderMed}`,
                    background: t.bgRaised,
                    color: t.textPri,
                    boxShadow: "0 16px 36px rgba(0,0,0,0.22)",
                  }}
                >
                  {planned.length > 0 && onChangeTerm && (
                    <SemesterMenuItem onSelect={onChangeTerm}>
                      Change term…
                    </SemesterMenuItem>
                  )}
                  {planned.length > 0 && (
                    <SemesterMenuItem onSelect={onClear}>
                      Clear planned courses
                    </SemesterMenuItem>
                  )}
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          )}
          {canRemove && (
            <button
              type="button"
              aria-label={`Remove ${termLabel(row.year, row.term)}`}
              aria-expanded={planned.length > 0 ? armed : undefined}
              onClick={() => {
                if (planned.length > 0) {
                  setArmed((value) => !value)
                  return
                }
                setArmed(false)
                onDeleteSemester?.()
              }}
              style={{
                width: 28,
                height: 28,
                display: "grid",
                placeItems: "center",
                padding: 0,
                borderRadius: 999,
                border: `1px solid ${armed ? t.red : t.border}`,
                background: armed ? t.redBg : t.bg,
                color: armed ? t.red : t.textSec,
                cursor: "pointer",
                opacity: showRemove ? 1 : 0,
                pointerEvents: showRemove ? "auto" : "none",
                transition: "opacity .12s ease",
              }}
            >
              <X size={14} />
            </button>
          )}
          </div>
        </div>
        <p
          style={{
            margin: "5px 0 0 25px",
            color: t.textMuted,
            fontSize: 12,
          }}
        >
          {credits.total > 0 ? `${credits.total} credits, ` : ""}
          {row.courses.length}{" "}
          {row.courses.length === 1 ? "course" : "courses"}
          {credits.unknown > 0 ? `, ${credits.unknown} unknown` : ""}
        </p>
        <div
          aria-label={`${credits.total} of 18 credits, ${workload.label} workload`}
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) auto",
            gap: 8,
            alignItems: "center",
            margin: "10px 0 0 25px",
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
                width: `${Math.min(100, (credits.total / 18) * 100)}%`,
                height: "100%",
                borderRadius: 999,
                background: workload.color(t),
              }}
            />
          </span>
          <span
            style={{
              color: workload.color(t),
              fontSize: 10,
              fontWeight: 750,
              whiteSpace: "nowrap",
            }}
          >
            {credits.total} / 18 CR · {workload.label}
          </span>
        </div>
      </div>
      {armed && (
        <div
          role="alert"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            marginBottom: 10,
            padding: "8px 10px",
            borderRadius: 10,
            border: `1px solid ${t.red}`,
            background: t.redBg,
            color: t.red,
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          <span>
            Remove {planned.length} planned{" "}
            {planned.length === 1 ? "course" : "courses"}?
          </span>
          <span style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setArmed(false)}
              style={{
                border: 0,
                background: "transparent",
                color: t.textSec,
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setArmed(false)
                onDeleteSemester?.()
              }}
              style={{
                borderRadius: 999,
                border: 0,
                background: t.red,
                color: "#fff",
                padding: "4px 10px",
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 800,
              }}
            >
              Remove
            </button>
          </span>
        </div>
      )}
      {draggingCourse && dropActive && (
        <div
          role="status"
          style={{
            marginBottom: 10,
            padding: "9px 10px",
            borderRadius: 10,
            background: t.amberBg,
            color: t.amber,
            fontSize: 11,
            fontWeight: 800,
          }}
        >
          Drop into {termLabel(row.year, row.term)}
          {draggingCourse.credits != null && (
            <>
              {" "}
              ·{" "}
              {credits.total +
                (draggingCourse.year === row.year &&
                draggingCourse.term === row.term
                  ? 0
                  : draggingCourse.credits)}{" "}
              credits
            </>
          )}
        </div>
      )}
      <div style={{ display: "grid", gap: 8 }}>
        {row.courses.length ? (
          row.courses.map((course) => {
            const plannedCourse = plannedByCode.get(course.code)
            return plannedCourse ? (
              <PlannedCourseCard
                key={course.code}
                t={t}
                course={plannedCourse}
                highlighted={
                  Boolean(highlightedRequirement) &&
                  Boolean(
                    plannedCourse.requirements?.some(
                      (requirement) =>
                        requirement.group_title ===
                        highlightedRequirement,
                    ),
                  )
                }
                onInspect={() =>
                  onInspect ? onInspect(plannedCourse) : onOpen()
                }
                onMove={() => onMove(plannedCourse)}
                onRemove={() => onRemove(plannedCourse)}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move"
                  event.dataTransfer.setData(
                    "text/plain",
                    `${plannedCourse.subject}:${plannedCourse.number}`,
                  )
                  onCourseDragStart?.(
                    `${plannedCourse.subject}:${plannedCourse.number}`,
                  )
                }}
                onDragEnd={() => onDragEnd?.()}
              />
            ) : (
              <div
                key={`${course.source}:${course.code}`}
                style={{
                  padding: 12,
                  border: `1px solid ${t.border}`,
                  borderLeft: `4px solid ${
                    course.source === "current" ? t.amber : t.green
                  }`,
                  borderRadius: 12,
                  background:
                    course.source === "current" ? t.amberWash : t.greenWash,
                }}
              >
                <CourseIdentity
                  t={t}
                  subject={course.code}
                  title={course.title}
                  credits={course.credits}
                  trailing={
                    course.source === "current" ? (
                      <span
                        style={{
                          color: t.amber,
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        In progress
                      </span>
                    ) : null
                  }
                />
              </div>
            )
          })
        ) : (
          <p style={{ margin: 0, color: t.textMuted, fontSize: 13 }}>
            No courses planned yet.
          </p>
        )}
      </div>
      {!readOnly && (
        <button
          type="button"
          onClick={onOpen}
          style={{
            width: "100%",
            minHeight: 40,
            marginTop: 10,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            borderRadius: 12,
            border: `1.5px dashed ${t.borderMed}`,
            background: "transparent",
            color: t.accent,
            cursor: "pointer",
            fontSize: 13,
            fontWeight: 750,
          }}
        >
          <Plus size={14} /> Add course
        </button>
      )}
    </article>
  )
}

// Rutgers publishes 12 credits as the undergraduate full-time floor and
// treats 18 as the normal upper edge before overload approval. These are
// general planning landmarks, not a personalized credit limit.
const FULL_TIME_FLOOR = 12
const STANDARD_LOAD = 15

function workloadFor(credits: number): {
  label: "Light" | "Moderate" | "Heavy"
  color: (t: AppTheme) => string
} {
  if (credits < FULL_TIME_FLOOR) {
    return { label: "Light", color: (t) => t.blue }
  }
  if (credits <= STANDARD_LOAD) {
    return { label: "Moderate", color: (t) => t.green }
  }
  return { label: "Heavy", color: (t) => t.amber }
}

function SemesterMenuItem({
  children,
  onSelect,
}: {
  children: React.ReactNode
  onSelect: () => void
}) {
  return (
    <Popover.Close asChild>
      <button
        type="button"
        onClick={onSelect}
        style={{
          width: "100%",
          minHeight: 38,
          display: "flex",
          alignItems: "center",
          padding: "0 10px",
          border: "none",
          borderRadius: 7,
          outline: "none",
          background: "transparent",
          cursor: "pointer",
          fontSize: 13,
          color: "inherit",
        }}
      >
        {children}
      </button>
    </Popover.Close>
  )
}
