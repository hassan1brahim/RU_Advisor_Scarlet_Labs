import type {
  DegreePlanCourse,
  DegreePlanCourseRef,
  DegreePlanProgramRequirements,
  DegreePlanSubRequirement,
  PlannedCourseInput,
} from "@/atlas/lib/api"

export type RequirementProgress = {
  required: number
  projected: number
  percent: number
  incomplete: boolean
}

export function subRequirementProgress(
  sub: DegreePlanSubRequirement,
): RequirementProgress {
  const fallbackProjected =
    sub.completed_count + sub.current_count + sub.planned_count
  const required = Math.max(
    0,
    sub.required_amount ?? fallbackProjected + sub.remaining_needed,
  )
  const projected = Math.min(
    required,
    Math.max(0, sub.projected_amount ?? required - sub.remaining_needed),
  )
  return {
    required,
    projected,
    percent: required > 0 ? Math.round((projected / required) * 100) : 0,
    incomplete: sub.pool_incomplete,
  }
}

function anyIncomplete(subs: DegreePlanSubRequirement[]): boolean {
  return subs.some((sub) => sub.pool_incomplete)
}

/** The Plan shows where the whole board leads: the audit's projection, which
 * counts every in-progress and planned course. Earned-only is the fallback for
 * a payload from before the server sent it. */
function planFraction(item: { progress_fraction?: number | null; projected_fraction?: number | null }): number | null {
  if (typeof item.projected_fraction === "number") return item.projected_fraction
  if (typeof item.progress_fraction === "number") return item.progress_fraction
  return null
}

function toPercent(fraction: number): number {
  return Math.round(Math.min(1, Math.max(0, fraction)) * 100)
}

/**
 * Completion for one requirement group, taken from the audit engine.
 *
 * The engine normalizes each requirement within its own unit, so a 12-credit
 * rule and a 4-course rule count equally. Summing raw amounts here instead
 * would weight credit rules roughly three times heavier purely because credits
 * are bigger numbers, and would disagree with the Graduation tab for the same
 * degree. Falls back to the local derivation only when an older cached payload
 * carries no fraction.
 */
export function groupProgressPercent(group: {
  progress_fraction?: number | null
  projected_fraction?: number | null
  sub_requirements: DegreePlanSubRequirement[]
}): { percent: number; incomplete: boolean } {
  const fraction = planFraction(group)
  if (fraction != null) {
    return {
      percent: toPercent(fraction),
      incomplete: anyIncomplete(group.sub_requirements),
    }
  }
  const derived = requirementProgress(group.sub_requirements)
  return { percent: derived.percent, incomplete: derived.incomplete }
}

/**
 * Completion for one program, counting the whole board (see planFraction). The
 * server computes it over EVERY requirement, including satisfied ones; `groups` is filtered to
 * outstanding work only, so it must never be used as a denominator here.
 */
export function programProgressPercent(
  program: DegreePlanProgramRequirements,
): { percent: number; incomplete: boolean } {
  const subs = program.groups.flatMap((group) => group.sub_requirements)
  const fraction = planFraction(program)
  if (fraction != null) {
    return {
      percent: toPercent(fraction),
      incomplete: anyIncomplete(subs),
    }
  }
  const derived = requirementProgress(subs)
  return { percent: derived.percent, incomplete: derived.incomplete }
}

/** Mean across programs, matching how the audit averages its own groups. */
export function overallProgressPercent(
  programs: DegreePlanProgramRequirements[],
): { percent: number; incomplete: boolean } {
  const each = programs.map(programProgressPercent)
  if (!each.length) return { percent: 0, incomplete: false }
  return {
    percent: Math.round(
      each.reduce((sum, item) => sum + item.percent, 0) / each.length,
    ),
    incomplete: each.some((item) => item.incomplete),
  }
}

export function requirementProgress(
  subs: DegreePlanSubRequirement[],
): RequirementProgress {
  const progress = subs.map(subRequirementProgress)
  const required = progress.reduce((sum, item) => sum + item.required, 0)
  const projected = progress.reduce((sum, item) => sum + item.projected, 0)
  return {
    required,
    projected,
    percent: required > 0 ? Math.round((projected / required) * 100) : 0,
    incomplete: progress.some((item) => item.incomplete),
  }
}

function uniqueRefs(refs: DegreePlanCourseRef[]): DegreePlanCourseRef[] {
  return [
    ...new Map(refs.map((course) => [course.code, course])).values(),
  ].sort((a, b) => a.code.localeCompare(b.code))
}

/**
 * Projects requirement rows through a whole-plan optimistic replacement.
 * Course-count rules update immediately. Credit rules update only when the
 * affected course has a known credit value; unknown credits remain unchanged
 * until the server audit reconciles them.
 *
 * Counts and remaining amounts move optimistically; `progress_fraction` and
 * `projected_fraction` do NOT. That number is produced by the audit engine's rule-tree evaluation, and
 * approximating it here would reintroduce a second implementation that can
 * disagree with the Graduation tab. A move never changes requirement
 * satisfaction at all, so only add and remove wait for the server.
 */
export function projectPlanRequirements(
  programs: DegreePlanProgramRequirements[],
  previousCourses: DegreePlanCourse[],
  nextCourses: PlannedCourseInput[],
): DegreePlanProgramRequirements[] {
  const previousCodes = new Set(
    previousCourses.map((course) => `${course.subject}:${course.number}`),
  )
  const nextCodes = new Set(
    nextCourses.map((course) => `${course.subject}:${course.number}`),
  )
  const added = [...nextCodes].filter((code) => !previousCodes.has(code))
  const removed = [...previousCodes].filter((code) => !nextCodes.has(code))
  if (!added.length && !removed.length) return programs

  const metadata = new Map(
    previousCourses.map((course) => [
      `${course.subject}:${course.number}`,
      course,
    ]),
  )
  return programs.map((program) => ({
    ...program,
    groups: program.groups.map((group) => {
      const subRequirements = group.sub_requirements.map((sub) => {
        const pool = new Set(sub.pool.map((course) => course.code))
        const planned = new Map(
          sub.planned_by.map((course) => [course.code, course]),
        )
        let delta = 0
        for (const code of removed) {
          if (!planned.delete(code) || !pool.has(code)) continue
          const credits = metadata.get(code)?.credits
          delta -= sub.unit === "course" ? 1 : (credits ?? 0)
        }
        for (const code of added) {
          if (!pool.has(code)) continue
          const course = metadata.get(code)
          planned.set(code, { code, title: course?.title ?? null })
          const credits = course?.credits
          delta += sub.unit === "course" ? 1 : (credits ?? 0)
        }
        const progress = subRequirementProgress(sub)
        const projected = Math.min(
          progress.required,
          Math.max(0, progress.projected + delta),
        )
        return {
          ...sub,
          planned_by: uniqueRefs([...planned.values()]),
          planned_count: planned.size,
          projected_amount: projected,
          remaining_needed: Math.max(0, progress.required - projected),
        }
      })
      const planned = uniqueRefs(
        subRequirements.flatMap((sub) => sub.planned_by),
      )
      return {
        ...group,
        sub_requirements: subRequirements,
        planned_count: planned.length,
        remaining_needed: subRequirements.reduce(
          (sum, sub) => sum + sub.remaining_needed,
          0,
        ),
      }
    }),
  }))
}
