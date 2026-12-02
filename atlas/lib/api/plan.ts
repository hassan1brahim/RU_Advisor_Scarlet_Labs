// The multi-semester degree plan and its recommendations.
//
// Split out of the 2,796-line lib/api.ts (#645). Re-exported from ./index,
// so no import path outside this directory changes.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { Term } from "../types"
import { projectPlanRequirements } from "@/atlas/lib/plan-requirements"
import { requestJson } from "./client"
import { QUERY_KEYS } from "./keys"
import { useSession } from "./auth"

export interface DegreePlanCourse {
  id: number
  subject: string
  number: string
  year: string
  term: Term
  created_at: string
  title?: string | null
  credits?: number | null
  offering_note?: string | null
  prerequisites?: string | null
  core_codes?: string[]
  requirements?: DegreePlanCourseRequirement[]
  prerequisite_warning?: string | null
}

export interface DegreePlanCourseRequirement {
  degree_id: string
  degree_name: string
  role: "primary_major" | "major" | "minor"
  group_title: string
  set_label: string | null
  satisfied: boolean
}

export type PlannedCourseInput = Pick<
  DegreePlanCourse,
  "subject" | "number" | "year" | "term"
>

export interface DegreePlanCourseRef {
  code: string
  title: string | null
  /** No recorded term ever listed it; the name, if any, is from the Rutgers catalog. */
  offered?: false
}

export interface DegreePlanSubRequirement {
  id: string
  title: string
  set_label?: string | null
  unit: "course" | "credit"
  remaining_needed: number
  required_amount?: number
  earned_amount?: number
  projected_amount?: number
  pool: DegreePlanCourseRef[]
  pool_total: number
  pool_source?: string
  pool_incomplete: boolean
  fulfilled_by: DegreePlanCourseRef[]
  current_by: DegreePlanCourseRef[]
  planned_by: DegreePlanCourseRef[]
  completed_count: number
  current_count: number
  planned_count: number
}

export interface DegreePlanRequirementGroup {
  id: string
  title: string
  remaining_needed: number
  completed_count: number
  current_count: number
  planned_count: number
  /** The audit engine's own completion for this requirement, 0..1. */
  progress_fraction: number | null
  /** The same, counting every in-progress and planned course on the board as passed. */
  projected_fraction?: number | null
  sub_requirements: DegreePlanSubRequirement[]
}

export interface DegreePlanProgramRequirements {
  degree_id: string
  name: string
  role: "primary_major" | "major" | "minor"
  /**
   * Program completion from the audit engine, 0..1, computed over EVERY
   * requirement including satisfied ones. `groups` below is filtered to
   * outstanding work, so it is not a valid denominator for a percentage.
   * Rendering this value is what keeps Plan and Graduation in agreement.
   */
  progress_fraction: number | null
  /** Program completion if every course on the Plan is passed. What the Plan rail shows. */
  projected_fraction?: number | null
  total_requirements: number
  satisfied_requirements: number
  groups: DegreePlanRequirementGroup[]
}

export interface DegreePlan {
  courses: DegreePlanCourse[]
  requirements: DegreePlanProgramRequirements[]
}

export interface DegreePlanRecommendation {
  code: string
  subject: string
  number: string
  title: string | null
  credits: number
  score: number
  reasons: string[]
  requirement_titles: string[]
  program_ids: string[]
  unlocks: string[]
  offering: {
    observations: number
    target_term_observations: number
    note: string | null
  }
}

export interface DegreePlanRecommendations {
  target: { year: string; term: Term }
  plan: DegreePlanCourse[]
  requirements: DegreePlanProgramRequirements[]
  recommendations: DegreePlanRecommendation[]
  projection: {
    max_per_term: number
    committed_terms: { year: string; term: Term; courses: string[] }[]
    terms: {
      year: number
      term: Term
      courses: { code: string; title: string | null; credits: number }[]
      term_credits: number
    }[]
    unplaceable: { code: string; reason: string }[]
    warnings: string[]
    graduates: { year: number; term: Term } | null
  }
}

export function useDegreePlan(enabled = true) {
  const { data: user } = useSession(enabled)
  return useQuery<DegreePlan>({
    queryKey: QUERY_KEYS.degreePlan,
    queryFn: () => requestJson<DegreePlan>("/degree-plan"),
    enabled: enabled && !!user,
  })
}

export function useReplaceDegreePlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (courses: PlannedCourseInput[]) =>
      requestJson<DegreePlan>("/degree-plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courses }),
      }),
    onMutate: async (courses) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.degreePlan })
      const previous = queryClient.getQueriesData({ queryKey: QUERY_KEYS.degreePlan })
      queryClient.setQueryData<DegreePlan>(QUERY_KEYS.degreePlan, (current) => ({
        courses: courses.map((course, index) => {
          const existing = current?.courses.find(
            (row) =>
              row.subject === course.subject && row.number === course.number,
          )
          return {
            ...existing,
            ...course,
            id: existing?.id ?? -(index + 1),
            created_at: existing?.created_at ?? new Date().toISOString(),
          }
        }),
        requirements: projectPlanRequirements(
          current?.requirements ?? [],
          current?.courses ?? [],
          courses,
        ),
      }))
      return { previous }
    },
    onError: (_error, _courses, context) => {
      for (const [key, value] of context?.previous ?? []) {
        queryClient.setQueryData(key, value)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.degreePlan })
      queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
    },
  })
}

export function useDegreePlanRecommendations(
  year: string,
  term: Term,
  pace: number,
  enabled = true,
) {
  const { data: user } = useSession(enabled)
  return useQuery<DegreePlanRecommendations>({
    queryKey: QUERY_KEYS.degreePlanRecommendations(year, term, pace),
    queryFn: () =>
      requestJson<DegreePlanRecommendations>(
        `/degree-plan/recommendations?${new URLSearchParams({
          year,
          term,
          maxPerTerm: String(pace),
        }).toString()}`,
      ),
    enabled: enabled && !!user,
  })
}
