// Transcript import, transfer credits and the completed-course record.
//
// Re-exported from ./index.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { CompletedCourse, TranscriptParseResponse, TranscriptTermFact } from "../types"
import { requestJson } from "./client"
import { QUERY_KEYS } from "./keys"
import { invalidateCalendars } from "./cache"
import { useSession } from "./auth"

// Transcript
export function useParseTranscript() {
  return useMutation({
    mutationFn: (text: string) =>
      requestJson<TranscriptParseResponse>("/transcript/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }),
  })
}

interface BulkCompletedItem {
  subject: string
  number: string
  offering_unit?: string | null
  course_name?: string | null
  grade?: string | null
  semester?: string | null
  counts_toward_audit?: boolean | null
  credits?: number | null
  section?: string | null
  pr_flag?: string | null
  external_institution?: string | null
}

interface BulkAddResult {
  imported: number
  total: number
  mode: string
  transfer_credits_imported: number
  term_facts_imported: number
}

interface TransferBucketInput {
  code: string
  course_name?: string | null
  semester?: string | null
  credits?: number | null
  external_institution?: string | null
}

export function useBulkAddCompleted() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ courses, transfer_credits = [], term_facts = [], mode }: { courses: BulkCompletedItem[]; transfer_credits?: TransferBucketInput[]; term_facts?: TranscriptTermFact[]; mode: "merge" | "replace" }) =>
      requestJson<BulkAddResult>("/completed-courses/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courses, transfer_credits, term_facts, mode }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.completedCourses })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.transferCredits })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.stats })
      queryClient.invalidateQueries({ queryKey: ["courses"] })
      queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
      invalidateCalendars(queryClient) // import rebuilds the "Current" calendar
    },
  })
}

// Completed Courses
export function useCompletedCourses(enabled = true) {
  const { data: user } = useSession(enabled)
  return useQuery<CompletedCourse[]>({
    queryKey: QUERY_KEYS.completedCourses,
    queryFn: () => requestJson<CompletedCourse[]>("/completed-courses"),
    enabled: enabled && !!user,  // personal data — skip the 401 when signed out
  })
}
