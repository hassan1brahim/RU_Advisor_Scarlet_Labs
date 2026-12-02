// Seat monitors and their web-push subscriptions.
//
// Split out of the 2,796-line lib/api.ts (#645). Re-exported from ./index,
// so no import path outside this directory changes.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { Monitor, MonitorCreated, MonitorLookup, SectionAlternatives, SemesterSelection } from "../types"
import { requestJson, requestVoid } from "./client"
import { QUERY_KEYS } from "./keys"
import { useSession } from "./auth"

export interface MonitorPushStatus {
  enabled: boolean
  public_key: string | null
  subscribed: boolean
}

// Monitors
export function useMonitors(semester?: SemesterSelection) {
  const { data: user } = useSession()
  return useQuery<Monitor[]>({
    queryKey: [...QUERY_KEYS.monitors, semester ?? "all"],
    queryFn: () => {
      const path = semester
        ? `/monitors?${new URLSearchParams({
            year: semester.year,
            term: semester.term,
            campus: semester.campus,
          }).toString()}`
        : "/monitors"
      return requestJson<Monitor[]>(path)
    },
    enabled: !!user,  // personal data — skip the 401 when signed out
  })
}

export function useMonitorLookup(indexNumber: string, semester: SemesterSelection) {
  return useQuery<MonitorLookup>({
    queryKey: [...QUERY_KEYS.monitorLookup(indexNumber), semester],
    queryFn: () =>
      requestJson<MonitorLookup>(
        `/monitors/${indexNumber}/lookup?${new URLSearchParams({
          year: semester.year,
          term: semester.term,
          campus: semester.campus,
        }).toString()}`
      ),
    enabled: /^\d{5}$/.test(indexNumber),
  })
}

/** Other open sections of a watched course that fit the student's calendar (#781). Fetched only when asked for. */
export function useSectionAlternatives(monitor: Monitor, enabled: boolean) {
  return useQuery<SectionAlternatives>({
    queryKey: [...QUERY_KEYS.sectionAlternatives(monitor.index_number), monitor.year, monitor.term, monitor.campus],
    queryFn: () =>
      requestJson<SectionAlternatives>(
        `/monitors/${monitor.index_number}/alternatives?${new URLSearchParams({
          year: monitor.year,
          term: monitor.term,
          campus: monitor.campus,
        }).toString()}`
      ),
    enabled,
    staleTime: 60_000,
  })
}

export function useMonitorPushStatus() {
  const { data: user } = useSession()
  return useQuery<MonitorPushStatus>({
    queryKey: QUERY_KEYS.monitorPushStatus,
    queryFn: () => requestJson<MonitorPushStatus>("/monitors/push/status"),
    enabled: !!user,
  })
}

export function useAddMonitor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      indexNumber,
      email,
      semester,
    }: {
      indexNumber: string
      email: string
      semester: SemesterSelection
    }) =>
      requestJson<MonitorCreated>("/monitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          index_number: Number.parseInt(indexNumber, 10),
          year: semester.year,
          term: semester.term,
          campus: semester.campus,
          email: email.trim(),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.monitors })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.stats })
    },
  })
}

export function useSaveMonitorPushSubscription() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      endpoint: string
      expirationTime?: string | null
      p256dh: string
      auth: string
    }) =>
      requestJson<MonitorPushStatus>("/monitors/push/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
    onSuccess: (status) => {
      queryClient.setQueryData(QUERY_KEYS.monitorPushStatus, status)
    },
  })
}

export function useRemoveMonitorPushSubscription() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (endpoint: string) =>
      requestVoid("/monitors/push/subscription", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.monitorPushStatus })
    },
  })
}

export function useRemoveMonitor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ indexNumber, semester }: { indexNumber: string; semester: SemesterSelection }) =>
      requestVoid(
        `/monitors/${indexNumber}?${new URLSearchParams({
          year: semester.year,
          term: semester.term,
          campus: semester.campus,
        }).toString()}`,
        { method: "DELETE" }
      ),
    // Optimistic: drop the watched section from the Monitor list immediately
    // (across every semester-keyed cache), rolling back if the delete fails.
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.monitors })
      const snapshots = queryClient.getQueriesData<Monitor[]>({ queryKey: QUERY_KEYS.monitors })
      const idx = Number.parseInt(vars.indexNumber, 10)
      queryClient.setQueriesData<Monitor[]>({ queryKey: QUERY_KEYS.monitors }, (list) =>
        list?.filter(
          (m) =>
            !(
              m.index_number === idx &&
              m.year === vars.semester.year &&
              m.term === vars.semester.term &&
              m.campus === vars.semester.campus
            ),
        ),
      )
      return { snapshots }
    },
    onError: (_e, _vars, ctx) => {
      ctx?.snapshots?.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.monitors })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.stats })
    },
  })
}
