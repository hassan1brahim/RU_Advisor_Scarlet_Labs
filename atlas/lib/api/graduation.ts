// Degree programs: the student's declared degrees and adding one.
//
// Re-exported from ./index.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { GraduationDegree, AddDegreeResult } from "../types"
import { requestJson, REFERENCE_DATA_STALE_TIME } from "./client"
import { QUERY_KEYS } from "./keys"
// Graduation
export function useGraduationDegrees(enabled = true) {
  return useQuery<GraduationDegree[]>({
    queryKey: QUERY_KEYS.graduationDegrees,
    enabled,
    queryFn: () => requestJson<GraduationDegree[]>("/graduation/degrees"),
    staleTime: REFERENCE_DATA_STALE_TIME,
  })
}

function useInvalidateDeclaredDegrees() {
  const queryClient = useQueryClient()
  return () => {
    // The stacked audits + the single-major audit share the graduation-progress
    // prefix; Core can shift if the primary changes elsewhere. Refetch all.
    queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.coreAudit })
  }
}

export function useAddUserDegree() {
  const invalidate = useInvalidateDeclaredDegrees()
  return useMutation({
    mutationFn: (body: { degreeId: string; kind: "major" | "minor" }) =>
      requestJson<AddDegreeResult>("/graduation/my-degrees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: invalidate,
  })
}
