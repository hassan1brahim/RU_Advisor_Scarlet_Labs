// Calendars: the list, the active one, and adding a section to it.
//
// Re-exported from ./index.
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { Term, Calendar, CalendarSection, CalendarSummary } from "../types"
import { requestJson, requestNullableJson } from "./client"
import { QUERY_KEYS } from "./keys"
import { useSession } from "./auth"
import { invalidateCalendars, rollbackCalendars } from "./cache"

// ── Calendars (the Schedule tab's multi-calendar store) ──────────────────────

export function useCalendars() {
  const { data: user } = useSession()
  return useQuery<CalendarSummary[]>({
    queryKey: QUERY_KEYS.calendars,
    queryFn: () => requestJson<CalendarSummary[]>("/calendars"),
    enabled: !!user,
  })
}

export function useActiveCalendar() {
  const { data: user } = useSession()
  return useQuery<Calendar | null>({
    queryKey: QUERY_KEYS.activeCalendar,
    // Nullable parser, not the strict one: a user with no active calendar is a
    // legitimate top-level null, which Nest/Express sends as an empty 200 body.
    queryFn: () => requestNullableJson<Calendar>("/calendars/active"),
    enabled: !!user,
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
