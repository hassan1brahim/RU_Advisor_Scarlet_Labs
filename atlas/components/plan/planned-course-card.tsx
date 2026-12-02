"use client"

import * as Popover from "@radix-ui/react-popover"
import { AlertTriangle, GripVertical, MoreHorizontal } from "lucide-react"

import { CoreCodeChips } from "@/atlas/components/ui/core-code-chips"
import { CourseIdentity } from "@/atlas/components/ui/course-identity"
import type { DegreePlanCourse } from "@/atlas/lib/api"
import type { AppTheme } from "@/atlas/lib/theme"

export function PlannedCourseCard({
  t,
  course,
  highlighted = false,
  onInspect,
  onMove,
  onRemove,
  onDragStart,
  onDragEnd,
}: {
  t: AppTheme
  course: DegreePlanCourse
  highlighted?: boolean
  onInspect: () => void
  onMove: () => void
  onRemove: () => void
  onDragStart?: (event: React.DragEvent<HTMLDivElement>) => void
  onDragEnd?: (event: React.DragEvent<HTMLDivElement>) => void
}) {
  const code = `${course.subject}:${course.number}`
  const requirement = course.requirements?.[0]
  const edge = course.prerequisite_warning ? t.red : t.blue
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${course.title || "Course"} ${code}`}
      onClick={onInspect}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault()
          onInspect()
        }
      }}
      draggable={Boolean(onDragStart)}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      style={{
        display: "grid",
        gridTemplateColumns: "auto minmax(0, 1fr) auto",
        gap: "7px 8px",
        alignItems: "flex-start",
        padding: 11,
        border: `1px solid ${highlighted ? t.amber : t.border}`,
        borderLeft: `4px solid ${highlighted ? t.amber : edge}`,
        borderRadius: 12,
        background: highlighted ? t.amberBg : t.bg,
        boxShadow: highlighted ? `0 0 0 1px ${t.amber}` : undefined,
        cursor: "pointer",
      }}
    >
      <button
        type="button"
        aria-label={`Drag ${code} to another semester`}
        title="Drag to another semester"
        onClick={(event) => event.stopPropagation()}
        style={{
          border: 0,
          background: "transparent",
          color: t.textMuted,
          cursor: "grab",
          padding: "5px 0",
        }}
      >
        <GripVertical size={16} />
      </button>
      <div style={{ minWidth: 0 }}>
        <CourseIdentity
          t={t}
          subject={course.subject}
          number={course.number}
          title={course.title}
          credits={course.credits}
          variant="row"
        />
      </div>
      <Popover.Root>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label={`More actions for ${code}`}
            onClick={(event) => event.stopPropagation()}
            style={{
              width: 32,
              height: 32,
              display: "grid",
              placeItems: "center",
              borderRadius: 999,
              border: `1px solid ${t.border}`,
              background: t.surface,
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
            <MenuItem onSelect={onInspect}>View course details</MenuItem>
            <MenuItem onSelect={onMove}>Move to semester…</MenuItem>
            <MenuItem onSelect={onRemove} danger>
              Remove from plan
            </MenuItem>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {(requirement || course.prerequisite_warning || (course.core_codes?.length ?? 0) > 0) && (
        <div
          style={{
            gridColumn: "2 / -1",
            display: "flex",
            flexWrap: "wrap",
            gap: 5,
          }}
        >
          {requirement && (
            <span
              title={`Counts toward ${requirement.group_title}${
                requirement.satisfied ? " (already satisfied)" : ""
              }`}
              style={{
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                borderRadius: 999,
                border: `1px solid ${t.blueBg}`,
                background: t.blueBg,
                color: t.blue,
                padding: "4px 7px",
                fontSize: 10,
                fontWeight: 750,
              }}
            >
              {requirement.group_title}
            </span>
          )}
          {course.prerequisite_warning && (
            <span
              role="status"
              title={course.prerequisite_warning}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                borderRadius: 999,
                border: `1px solid ${t.red}`,
                background: t.redBg,
                color: t.red,
                padding: "4px 7px",
                fontSize: 10,
                fontWeight: 750,
              }}
            >
              <AlertTriangle size={11} /> Prerequisites
            </span>
          )}
          <CoreCodeChips t={t} codes={course.core_codes} />
        </div>
      )}
    </div>
  )
}

function MenuItem({
  children,
  onSelect,
  danger = false,
}: {
  children: React.ReactNode
  onSelect: () => void
  danger?: boolean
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
          color: danger ? "#a83838" : "inherit",
        }}
      >
        {children}
      </button>
    </Popover.Close>
  )
}
