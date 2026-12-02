"use client"

import type { ReactNode } from "react"

import {
  formatCourseCode,
  formatCourseTitle,
  formatCredits,
} from "@/atlas/lib/course-format"
import type { AppTheme } from "@/atlas/lib/theme"

/**
 * One way to write a course anywhere in the product.
 *
 * Every tab had invented its own row: Transcript led with the code, Schedule's
 * list shouted the title, Roadmap abbreviated aggressively. Same course, three
 * appearances. Casing and code formatting come from lib/course-format; this
 * owns the typography and layout around them.
 *
 * Variants:
 *   row     two lines — title, then code · credits, with status on the right.
 *           The default, and the right choice on mobile and in cards that have
 *           vertical room.
 *   compact one line — code, title, credits. For dense desktop tables where a
 *           second line per course would double the height of the list.
 *   inline   just the formatted title. For calendar blocks and graph nodes,
 *           which supply their own container and cannot afford a code.
 *   grid    the code and title as two BARE cells, for a parent that owns the
 *           column widths. Returns a fragment rather than a wrapper so the
 *           cells participate in the parent grid directly — that is what keeps
 *           a long title from pushing the right-hand metadata around.
 */
export type CourseIdentityVariant = "row" | "compact" | "inline" | "grid"

export interface CourseIdentityProps {
  t: AppTheme
  /** Either a joined "198:206" or a bare subject when `number` is given. */
  subject: string
  number?: string | null
  title?: string | null
  credits?: number | null
  variant?: CourseIdentityVariant
  /** Rendered right-aligned: a status chip, a grade, an action. */
  trailing?: ReactNode
  /** Muted line beneath the code, e.g. "Usually offered in Spring and Fall". */
  meta?: string | null
}

/** Shown when the catalog has no title at all, rather than an empty gap. */
const MISSING_TITLE = "Course title unavailable"

export function CourseIdentity({
  t,
  subject,
  number,
  title,
  credits,
  variant = "row",
  trailing,
  meta,
}: CourseIdentityProps) {
  const code = formatCourseCode(subject, number)
  const displayTitle = formatCourseTitle(title) || MISSING_TITLE
  const creditLabel = formatCredits(credits, variant === "compact" ? "short" : "long")

  // textSec rather than textMuted: the code is secondary to the title, but at
  // muted weight in monospace it was close to disappearing.
  const codeStyle = {
    fontFamily: t.mono,
    fontSize: 12,
    color: t.textSec,
    flexShrink: 0,
  } as const

  if (variant === "inline") {
    return <span style={{ fontWeight: 600 }}>{displayTitle}</span>
  }

  if (variant === "grid") {
    return (
      <>
        <span style={codeStyle}>{code}</span>
        <span
          style={{
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            color: title ? t.textPri : t.textMuted,
          }}
        >
          {displayTitle}
        </span>
      </>
    )
  }

  if (variant === "compact") {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 10,
          minWidth: 0,
          width: "100%",
        }}
      >
        <span style={{ ...codeStyle, minWidth: 62 }}>{code}</span>
        <span
          style={{
            flex: 1,
            minWidth: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            color: title ? t.textPri : t.textMuted,
          }}
        >
          {displayTitle}
        </span>
        {creditLabel && (
          <span style={{ ...codeStyle, fontSize: 11 }}>{creditLabel}</span>
        )}
        {trailing}
      </div>
    )
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 12,
        minWidth: 0,
        width: "100%",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontWeight: 650,
            lineHeight: 1.35,
            color: title ? t.textPri : t.textMuted,
          }}
        >
          {displayTitle}
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 8,
            marginTop: 2,
            flexWrap: "wrap",
          }}
        >
          <span style={codeStyle}>{code}</span>
          {creditLabel && (
            <span style={{ fontSize: 12, color: t.textMuted }}>
              · {creditLabel}
            </span>
          )}
        </div>
        {meta && (
          <div style={{ marginTop: 4, fontSize: 12, color: t.textMuted }}>
            {meta}
          </div>
        )}
      </div>
      {trailing && <div style={{ flexShrink: 0 }}>{trailing}</div>}
    </div>
  )
}
