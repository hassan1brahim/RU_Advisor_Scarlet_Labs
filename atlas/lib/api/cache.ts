// Cache helpers shared by the modules that mutate calendars.
//
// Internal to lib/api/ and not re-exported from ./index, so components can't
// invalidate query keys behind the hooks' backs.

import type { useQueryClient } from "@tanstack/react-query"
import type { Calendar, CalendarSummary } from "../types"
import { QUERY_KEYS } from "./keys"

export function invalidateCalendars(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: QUERY_KEYS.calendars })
}

export function rollbackCalendars(
  queryClient: ReturnType<typeof useQueryClient>,
  ctx?: { prevActive?: Calendar | null; prevSummaries?: CalendarSummary[] },
) {
  if (ctx?.prevActive !== undefined) queryClient.setQueryData(QUERY_KEYS.activeCalendar, ctx.prevActive)
  if (ctx?.prevSummaries !== undefined) queryClient.setQueryData(QUERY_KEYS.calendars, ctx.prevSummaries)
}
