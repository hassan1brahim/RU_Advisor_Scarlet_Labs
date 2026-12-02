import { ApiError } from "@/atlas/lib/api"
import type { SemesterSelection } from "@/atlas/lib/types"

export type MonitorEntryMethod = "search_result" | "index_form" | "course_section"
export type MonitorBlockedReason = "invalid_index" | "invalid_email" | "invalid_semester" | "duplicate" | "request_pending" | "signed_out"
export type MonitorFailureKind = "duplicate" | "section_not_found" | "webreg_unavailable" | "server_failure" | "validation" | "network"

export function monitorSemesterCategory(semester: SemesterSelection, now = new Date()): "current_year" | "future" | "past" {
  const year = Number.parseInt(semester.year, 10)
  if (year > now.getFullYear()) return "future"
  if (year < now.getFullYear()) return "past"
  return "current_year"
}

export function monitorFailureKind(error: unknown): MonitorFailureKind {
  if (!(error instanceof ApiError)) return "network"
  if (error.status === 409) return "duplicate"
  if (error.status === 404) return "section_not_found"
  if (error.status === 502 || error.status === 503 || error.status === 504) return "webreg_unavailable"
  if (error.status >= 500 || error.status === 0) return "server_failure"
  return "validation"
}
