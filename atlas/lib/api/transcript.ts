// Transcript import, transfer credits and the completed-course record.
//
// Split out of the 2,796-line lib/api.ts (#645). Re-exported from ./index,
// so no import path outside this directory changes.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { CompletedCourse, TranscriptParseResponse, TranscriptTermFact, TransferCredit } from "../types"
import { requestJson, requestVoid } from "./client"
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

export interface BulkCompletedItem {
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

export interface BulkAddResult {
  imported: number
  total: number
  mode: string
  transfer_credits_imported: number
  term_facts_imported: number
}

export interface TransferBucketInput {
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

export interface MapTransferCreditInput {
  id: number
  equivalent_subject: string
  equivalent_number: string
  external_institution?: string | null
  external_course_code?: string | null
  evidence_source?: "personal" | "njtransfer" | "department" | "transcript"
  source_url?: string | null
  use_in_planning?: boolean
}

function invalidateTransferPlanning(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: QUERY_KEYS.transferCredits })
  queryClient.invalidateQueries({ queryKey: QUERY_KEYS.completedCourses })
  queryClient.invalidateQueries({ queryKey: ["courses"] })
  queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
  queryClient.invalidateQueries({ queryKey: ["graduation-core"] })
  queryClient.invalidateQueries({ queryKey: QUERY_KEYS.stats })
}

export function useTransferCredits(enabled = true) {
  const { data: user } = useSession(enabled)
  return useQuery<TransferCredit[]>({
    queryKey: QUERY_KEYS.transferCredits,
    queryFn: () => requestJson<TransferCredit[]>("/transfer-credits"),
    enabled: enabled && !!user,
  })
}

export function useMapTransferCredit() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: MapTransferCreditInput) =>
      requestJson<TransferCredit>(`/transfer-credits/${id}/equivalency`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateTransferPlanning(queryClient),
  })
}

export function useUnmapTransferCredit() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) =>
      requestJson<TransferCredit>(`/transfer-credits/${id}/equivalency`, { method: "DELETE" }),
    onSuccess: () => invalidateTransferPlanning(queryClient),
  })
}

// Self-serve "delete my data": clears every completed course/grade for the
// signed-in user. The account, advisor chats, monitors, schedules, and
// analytics are untouched, so the user stays signed in on an empty transcript.
// Invalidations mirror useBulkAddCompleted (the inverse write) so the catalog,
// graduation audit, and stats all repaint against the now-empty set.
export function useDeleteMyCourses() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () =>
      requestJson<{ ok: boolean; deleted: number }>("/completed-courses", {
        method: "DELETE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.completedCourses })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.stats })
      queryClient.invalidateQueries({ queryKey: ["courses"] })
      queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
      invalidateCalendars(queryClient) // the "Current" calendar is derived from courses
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

export function useAddCompleted() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ subject, number, grade, credits, semester, course_name }: { subject: string; number: string; grade?: string; credits?: number | null; semester?: string | null; course_name?: string | null }) =>
      requestJson<CompletedCourse>("/completed-courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          number,
          grade: grade || null,
          credits: credits ?? null,
          semester: semester || null,
          course_name: course_name || null,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.completedCourses })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.stats })
      queryClient.invalidateQueries({ queryKey: ["courses"] })
      queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
    },
  })
}

export function useAssumeCompleted() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ subject, number, course_name }: { subject: string; number: string; course_name?: string | null }) =>
      requestJson<CompletedCourse>("/completed-courses/assume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, number, course_name: course_name || null }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.completedCourses })
      queryClient.invalidateQueries({ queryKey: ["courses"] })
    },
  })
}

export function useUpdateCompleted() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      subject,
      number,
      counts_toward_audit,
    }: {
      subject: string
      number: string
      counts_toward_audit: boolean | null
    }) =>
      requestJson<CompletedCourse>(`/completed-courses/${subject}/${number}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ counts_toward_audit }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.completedCourses })
      queryClient.invalidateQueries({ queryKey: ["courses"] })
      queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
    },
  })
}

export function useRemoveCompleted() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ subject, number }: { subject: string; number: string }) =>
      requestVoid(`/completed-courses/${subject}/${number}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.completedCourses })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.stats })
      queryClient.invalidateQueries({ queryKey: ["courses"] })
      queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
    },
  })
}
