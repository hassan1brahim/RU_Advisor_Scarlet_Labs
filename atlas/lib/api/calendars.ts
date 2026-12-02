// The Schedule tab multi-calendar store, generation, .ics export and WebReg import.
//
// Split out of the 2,796-line lib/api.ts (#645). Re-exported from ./index,
// so no import path outside this directory changes.
import { withSampleHeader } from "@/atlas/lib/sample"

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { SemesterSelection, Term, Calendar, CalendarSection, CalendarSummary, ScheduleConstraints, GenerateSchedulesResponse, WebregRefreshDiff, ScheduleImagePreview } from "../types"
import { requestJson, requestNullableJson, requestVoid, API_BASE } from "./client"
import { QUERY_KEYS } from "./keys"
import { useSession } from "./auth"
import { invalidateCalendars, rollbackCalendars } from "./cache"


// Restore the calendar caches from an optimistic-mutation snapshot on failure.



// ── Calendars (the Schedule tab's multi-calendar store) ──────────────────────

export function useCalendars() {
  const { data: user } = useSession()
  return useQuery<CalendarSummary[]>({
    queryKey: QUERY_KEYS.calendars,
    queryFn: () => requestJson<CalendarSummary[]>("/calendars"),
    enabled: !!user,
  })
}

export function useGenerateSchedules() {
  return useMutation({
    mutationFn: (constraints: ScheduleConstraints) =>
      requestJson<GenerateSchedulesResponse>("/schedules/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(constraints),
      }),
  })
}

/** One calendar by id — the advisor chat reads the calendar it's scoped to so
 * its view stays in step with edits it makes. */
export function useCalendarById(id: number | null) {
  return useQuery<Calendar>({
    queryKey: ["calendar", id],
    queryFn: () => requestJson<Calendar>(`/calendars/${id}`),
    enabled: id != null,
  })
}

export interface CourseSuggestion {
  code: string
  title: string | null
  credits: string | null
  /** The unmet degree requirement this course would count toward. */
  reason: string
}

/** Degree-relevant courses that are offered this term AND registerable. The
 * server does this because eligibility (prereqs, offerings) isn't in the audit
 * pool the client can see. */
export function useCourseSuggestions(semester: SemesterSelection, enabled: boolean) {
  return useQuery<CourseSuggestion[]>({
    queryKey: ["schedule-suggestions", semester.year, semester.term, semester.campus],
    queryFn: () => requestJson<CourseSuggestion[]>(
      `/schedules/suggestions?year=${semester.year}&term=${semester.term}&campus=${semester.campus}`,
    ),
    enabled,
  })
}

/** Overwrite a planning calendar with a chosen generated option. The server
 * snapshots the prior contents, so this is undoable via useRevertCalendar. */
export function useApplyGeneratedSchedule() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ calendarId, ...body }: {
      calendarId: number
      sections: { subject: string; number: string; index: number; note?: string | null }[]
    }) => requestJson<Calendar>(`/calendars/${calendarId}/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    onSuccess: () => invalidateCalendars(queryClient),
  })
}

/** Undo the last overwrite of a calendar (an applied option, or an advisor edit). */
export function useRevertCalendar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => requestJson<Calendar>(`/calendars/${id}/revert`, { method: "POST" }),
    onSuccess: () => invalidateCalendars(queryClient),
  })
}

export function useActiveCalendar() {
  const { data: user } = useSession()
  return useQuery<Calendar | null>({
    queryKey: QUERY_KEYS.activeCalendar,
    // Nullable parser, not the strict one: a user with no active calendar is a
    // legitimate top-level null, which Nest/Express puts on the wire as an empty
    // 200. requestJson treated that as unparseable and reported ~425 false
    // invalid_response failures across 67 users.
    queryFn: () => requestNullableJson<Calendar>("/calendars/active"),
    enabled: !!user,
  })
}

// ── Calendar export (.ics) ──
// Free static download: fetch the file with credentials and trigger a save. Not
// a hook because it's a one-shot action, not cached state.
export async function downloadCalendarIcs(calendarId: number): Promise<void> {
  const res = await fetch(`${API_BASE}/calendars/${calendarId}/ics`, {
    credentials: "include",
    headers: withSampleHeader(),
  })
  if (!res.ok) {
    if (res.status === 409) {
      throw new Error("Calendar export isn't available for this term yet.")
    }
    throw new Error("Could not download the calendar file.")
  }
  const cd = res.headers.get("content-disposition") ?? ""
  const filename = cd.match(/filename="?([^"]+)"?/)?.[1] ?? "schedule.ics"
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export interface IcsCoverage {
  supported: { term: string; year: string; firstDay: string; lastDay: string }[]
}

export function useIcsCoverage(enabled = true) {
  const { data: user } = useSession()
  return useQuery<IcsCoverage>({
    queryKey: ["calendars", "ics-coverage"],
    queryFn: () => requestJson<IcsCoverage>("/calendars/ics-coverage"),
    enabled: enabled && !!user,
    staleTime: 12 * 60 * 60 * 1000,
  })
}

// Pro live feed: a revocable subscribe URL for calendar apps.
export interface CalendarFeed {
  active: boolean
  url: string | null
}
export function useCalendarFeed(calendarId: number | null) {
  const { data: session } = useSession()
  return useQuery<CalendarFeed>({
    queryKey: ["calendar-feed", calendarId],
    queryFn: () => requestJson<CalendarFeed>(`/calendars/${calendarId}/feed`),
    enabled: !!session && calendarId != null && session.plan === "pro",
    staleTime: 60 * 1000,
  })
}
export function useCreateCalendarFeed() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (calendarId: number) =>
      requestJson<{ url: string }>(`/calendars/${calendarId}/feed`, { method: "POST" }),
    onSuccess: (_data, calendarId) =>
      queryClient.invalidateQueries({ queryKey: ["calendar-feed", calendarId] }),
  })
}
export function useRevokeCalendarFeed() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (calendarId: number) =>
      requestJson<{ active: boolean }>(`/calendars/${calendarId}/feed`, { method: "DELETE" }),
    onSuccess: (_data, calendarId) =>
      queryClient.invalidateQueries({ queryKey: ["calendar-feed", calendarId] }),
  })
}

// Create a calendar from pasted WebReg "Registered Courses" text. Indexes not in
// the term's catalog come back as `unresolved` (shown to the user, never guessed).
export interface WebregImportResult {
  calendar: Calendar
  added: number
  unresolved: { subject: string; number: string; index: number }[]
}
export function useImportWebreg() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { text?: string; name?: string | null; year: string; term: Term; campus: string }) =>
      requestJson<WebregImportResult>("/calendars/import-webreg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateCalendars(queryClient),
  })
}

// Re-link a calendar that ALREADY has courses on it, rather than creating a
// second one for the same term. Two calls on purpose: the student sees what
// changes before anything is written, because a refresh that quietly dropped a
// hand-added course would be worse than leaving the data stale (#757).
export function usePreviewWebregRefresh() {
  return useMutation({
    mutationFn: ({ id, text }: { id: number; text: string }) =>
      requestJson<WebregRefreshDiff>(`/calendars/${id}/refresh-webreg/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }),
  })
}

export interface WebregRefreshResult {
  calendar: Calendar
  diff: WebregRefreshDiff
}
export function useApplyWebregRefresh() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, text }: { id: number; text: string }) =>
      requestJson<WebregRefreshResult>(`/calendars/${id}/refresh-webreg`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }),
    onSuccess: (result) => {
      invalidateCalendars(queryClient)
      queryClient.invalidateQueries({ queryKey: ["calendar", result.calendar.id] })
    },
  })
}

// Re-link from a photo of the schedule. Same preview-then-confirm shape as the
// paste flow, but the apply additionally reconciles the transcript's
// in-progress rows for the term, so one upload fixes both stale areas (#757).
export function usePreviewScheduleImage() {
  return useMutation({
    mutationFn: ({ id, image }: { id: number; image: string }) =>
      requestJson<ScheduleImagePreview>(`/calendars/${id}/refresh-image/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image }),
      }),
  })
}

// Applies a previewed extraction by id, never an image. That is what keeps the
// vision model off the confirm path: it cannot re-bill, cannot be slow, and
// cannot write a diff different from the one the student was shown.
export function useApplyScheduleImage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, extractionId }: { id: number; extractionId: string }) =>
      requestJson<ScheduleImagePreview>(`/calendars/${id}/refresh-image`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ extraction_id: extractionId }),
      }),
    // The transcript half of this write is why the completed-courses and
    // graduation caches are invalidated too: a stale audit after a confirmed
    // re-link is the exact problem this flow exists to fix.
    onSuccess: (_result, { id }) => {
      invalidateCalendars(queryClient)
      queryClient.invalidateQueries({ queryKey: ["calendar", id] })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.completedCourses })
      // Listed out rather than a "graduation" prefix: the audit caches are
      // keyed ["graduation-progress"], ["graduation-degrees"] and
      // ["graduation-core"], so a shorter prefix matches none of them.
      queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
      queryClient.invalidateQueries({ queryKey: ["graduation-degrees"] })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.coreAudit })
    },
  })
}

/**
 * Import a screenshot into a calendar that does not exist yet.
 *
 * The refresh hooks above are all `:id`-scoped, which is why the empty state —
 * the screen a first-time student lands on, and the import gate most one-day
 * users never pass — had no screenshot path. These two mirror them exactly,
 * except the calendar is created on confirm rather than updated.
 */
export function usePreviewImportScheduleImage() {
  return useMutation({
    mutationFn: ({
      image,
      year,
      term,
      campus,
    }: { image: string; year: string; term: Term; campus: string }) =>
      requestJson<ScheduleImagePreview>("/calendars/import-image/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image, year, term, campus }),
      }),
  })
}

export function useApplyImportScheduleImage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      extractionId,
      year,
      term,
      campus,
      name,
    }: {
      extractionId: string
      year: string
      term: Term
      campus: string
      name?: string | null
    }) =>
      requestJson<{ calendar_id: number; preview: ScheduleImagePreview }>("/calendars/import-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ extraction_id: extractionId, year, term, campus, name }),
      }),
    // Same fan-out as the refresh confirm: this writes transcript in-progress
    // rows too, so a stale audit right after an import is the same bug.
    onSuccess: (result) => {
      invalidateCalendars(queryClient)
      queryClient.invalidateQueries({ queryKey: ["calendar", result.calendar_id] })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.completedCourses })
      queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
      queryClient.invalidateQueries({ queryKey: ["graduation-degrees"] })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.coreAudit })
    },
  })
}

/**
 * Whether image import can run at all.
 *
 * Read up front so a missing GEMINI_API_KEY shows the paste flow instead of an
 * upload button that 503s when tapped. Cached for the session: it is a
 * deployment fact, not user state.
 */
export function useImageImportAvailable() {
  const { data: user } = useSession()
  return useQuery<{ available: boolean }>({
    queryKey: ["calendars", "image-import"],
    queryFn: () => requestJson<{ available: boolean }>("/calendars/image-import"),
    enabled: !!user,
    staleTime: 12 * 60 * 60 * 1000,
  })
}

export function useCreateCalendar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { name?: string | null; year: string; term: Term; campus: string }) =>
      requestJson<Calendar>("/calendars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateCalendars(queryClient),
  })
}

/** Copies a calendar server-side in one write. Never create-then-add-N: those
 *  adds are read-modify-writes over the same JSON array and lose each other. */
export function useDuplicateCalendar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string | null }) =>
      requestJson<Calendar>(`/calendars/${id}/duplicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => invalidateCalendars(queryClient),
  })
}

export function useRenameCalendar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string | null }) =>
      requestJson<Calendar>(`/calendars/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => invalidateCalendars(queryClient),
  })
}

export function useDeleteCalendar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => requestVoid(`/calendars/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidateCalendars(queryClient),
  })
}

export function useSetActiveCalendar() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) =>
      requestJson<Calendar>("/calendars/active", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      }),
    onSuccess: () => invalidateCalendars(queryClient),
  })
}

export function useAddCalendarSection() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      calendarId,
      subject,
      number,
      index,
      added_by = "user",
      note,
    }: {
      calendarId: number
      subject: string
      number: string
      index: number
      added_by?: "user" | "ai"
      note?: string | null
    }) =>
      requestJson<Calendar>(`/calendars/${calendarId}/sections`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, number, index, added_by, note }),
      }),
    // Optimistic: drop the class onto the active calendar (and bump its summary
    // count) instantly, so the tile appears the moment you tap instead of after
    // the round-trip. Meeting times/title hydrate from the catalog by index, so
    // a bare {subject, number, index} row renders correctly right away.
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.calendars })
      const prevActive = queryClient.getQueryData<Calendar | null>(QUERY_KEYS.activeCalendar)
      const prevSummaries = queryClient.getQueryData<CalendarSummary[]>(QUERY_KEYS.calendars)
      if (prevActive && prevActive.id === vars.calendarId && !prevActive.sections.some((s) => s.index === vars.index)) {
        const optimistic: CalendarSection = {
          subject: vars.subject,
          number: vars.number,
          index: vars.index,
          section: null,
          title: null,
          credits: null,
          added_by: vars.added_by ?? "user",
          note: vars.note ?? null,
        }
        queryClient.setQueryData<Calendar | null>(QUERY_KEYS.activeCalendar, (old) =>
          old ? { ...old, sections: [...old.sections, optimistic] } : old,
        )
      }
      if (prevSummaries) {
        queryClient.setQueryData<CalendarSummary[]>(
          QUERY_KEYS.calendars,
          prevSummaries.map((c) => (c.id === vars.calendarId ? { ...c, count: c.count + 1 } : c)),
        )
      }
      return { prevActive, prevSummaries }
    },
    onError: (_e, _vars, ctx) => rollbackCalendars(queryClient, ctx),
    onSettled: () => invalidateCalendars(queryClient),
  })
}

export function useRemoveCalendarSection() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ calendarId, index }: { calendarId: number; index: number }) =>
      requestJson<Calendar>(`/calendars/${calendarId}/sections/${index}`, {
        method: "DELETE",
      }),
    // Optimistic: pull the tile off the active calendar (and drop its summary
    // count) instantly, rolling back if the delete fails.
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.calendars })
      const prevActive = queryClient.getQueryData<Calendar | null>(QUERY_KEYS.activeCalendar)
      const prevSummaries = queryClient.getQueryData<CalendarSummary[]>(QUERY_KEYS.calendars)
      const removed = !!prevActive && prevActive.id === vars.calendarId && prevActive.sections.some((s) => s.index === vars.index)
      if (removed) {
        queryClient.setQueryData<Calendar | null>(QUERY_KEYS.activeCalendar, (old) =>
          old ? { ...old, sections: old.sections.filter((s) => s.index !== vars.index) } : old,
        )
      }
      if (prevSummaries && removed) {
        queryClient.setQueryData<CalendarSummary[]>(
          QUERY_KEYS.calendars,
          prevSummaries.map((c) => (c.id === vars.calendarId ? { ...c, count: Math.max(0, c.count - 1) } : c)),
        )
      }
      return { prevActive, prevSummaries }
    },
    onError: (_e, _vars, ctx) => rollbackCalendars(queryClient, ctx),
    onSettled: () => invalidateCalendars(queryClient),
  })
}

// Free public schedule link. The URL is assembled on the frontend so it points
// at the web app rather than the API host in split-domain production.
export interface CalendarShare {
  active: boolean
  token: string | null
  expiresAt: string | null
  showLocations: boolean
  privacyBlocked?: boolean
  locationsBlocked?: boolean
}

export function useCalendarShare(calendarId: number | null) {
  const { data: session } = useSession()
  return useQuery<CalendarShare>({
    queryKey: ["calendar-share", calendarId],
    queryFn: () => requestJson<CalendarShare>(`/calendars/${calendarId}/share`),
    enabled: !!session && calendarId != null,
    staleTime: 60 * 1000,
  })
}

export function useCreateCalendarShare() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ calendarId, showLocations }: { calendarId: number; showLocations: boolean }) =>
      requestJson<CalendarShare>(`/calendars/${calendarId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ showLocations }),
      }),
    onSuccess: (_data, variables) =>
      queryClient.invalidateQueries({ queryKey: ["calendar-share", variables.calendarId] }),
  })
}

export function useRevokeCalendarShare() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (calendarId: number) =>
      requestJson<{ active: boolean }>(`/calendars/${calendarId}/share`, { method: "DELETE" }),
    onSuccess: (_data, calendarId) =>
      queryClient.invalidateQueries({ queryKey: ["calendar-share", calendarId] }),
  })
}
