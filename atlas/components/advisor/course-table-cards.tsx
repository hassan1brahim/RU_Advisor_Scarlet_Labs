"use client"

import { useCoursesByCodes } from "@/atlas/lib/api"
import type { AppTheme } from "@/atlas/lib/theme"
import type { RecommendedCourse } from "./shared"
import { CourseCard } from "@/atlas/components/courses/course-card"

/**
 * Renders a course table the advisor emitted as a stack of hydrated course
 * cards instead of a raw markdown table — real titles, credits, live open/closed
 * status, ratings. Uses the same expandable Courses-tab card as the catalog and
 * the recommendation board (click → all sections → add to a calendar), so the
 * advisor and Courses tab behave identically. The catalog is the source of
 * truth, so the model's bare codes become full, scannable cards. Codes keep the
 * table's order (the backend preserves it); anything not in the catalog is noted.
 */
export function CourseTableCards({ codes, t, isMobile }: { codes: RecommendedCourse[]; t: AppTheme; isMobile: boolean }) {
  const { data: courses = [], isLoading } = useCoursesByCodes(codes)

  if (codes.length === 0) return null
  if (isLoading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8, margin: "8px 0 12px" }}>
        {Array.from({ length: Math.min(codes.length, 4) }).map((_, i) => (
          <div
            key={i}
            style={{ height: 64, background: t.surface, border: `1px solid ${t.border}`, borderRadius: 9, opacity: 0.6 }}
          />
        ))}
      </div>
    )
  }
  if (courses.length === 0) return null

  const missing = codes.length - courses.length

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, margin: "8px 0 12px" }}>
      {courses.map((course) => (
        <CourseCard key={`${course.subject}:${course.number}`} course={course} t={t} openOnly={false} isMobile={isMobile} />
      ))}
      {missing > 0 && (
        <div style={{ fontSize: 11, color: t.textMuted }}>
          +{missing} not in the current catalog
        </div>
      )}
    </div>
  )
}
