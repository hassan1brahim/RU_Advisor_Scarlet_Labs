import type { Calendar, CalendarSummary, Term } from "@/atlas/lib/types"
import { termLabel } from "@/atlas/lib/terms"

export interface CalendarTerm {
  year: string
  term: Term
  campus: string
}

export async function resolveCalendarIdForTerm(
  term: CalendarTerm,
  deps: {
    active: Calendar | null | undefined
    calendars: CalendarSummary[] | undefined
    createCal: { mutateAsync: (body: { name?: string | null; year: string; term: Term; campus: string }) => Promise<Calendar> }
    setActiveCal: { mutateAsync: (id: number) => Promise<Calendar> }
  },
): Promise<number> {
  const sameTerm = (c: { year: string; term: string; campus: string }) =>
    c.year === term.year && c.term === term.term && c.campus === term.campus

  if (deps.active && sameTerm(deps.active)) return deps.active.id

  const existing = deps.calendars?.find(sameTerm)
  if (existing) {
    await deps.setActiveCal.mutateAsync(existing.id)
    return existing.id
  }

  const created = await deps.createCal.mutateAsync({
    name: `My ${termLabel(term.year, term.term)}`,
    year: term.year,
    term: term.term,
    campus: term.campus,
  })
  return created.id
}
