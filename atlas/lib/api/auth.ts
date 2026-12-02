// The guest session and its profile.
//
// Re-exported from ./index.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { Term, User } from "../types"
import { requestJson, requestNullableJson, readCachedSession, writeCachedSession } from "./client"

export function useSession(enabled = true) {
  return useQuery<User | null>({
    queryKey: ["session"],
    enabled,
    queryFn: async () => {
      const user = await requestNullableJson<User>("/auth/me")
      writeCachedSession(user)
      return user
    },
    initialData: readCachedSession,
    // Treat the cached session as stale so a fresh page load still revalidates
    // against /auth/me in the background — otherwise staleTime would trust an
    // expired session (and 401 every private query) for up to 5 minutes.
    initialDataUpdatedAt: 0,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (patch: { major?: string; homeCampus?: string; gradYear?: string; hideScheduleFromFriends?: boolean; hideClassLocations?: boolean; lastTerm?: Term; lastYear?: string; onboardingStep?: number; onboardingCompleted?: boolean; onboardingDismissed?: boolean }) =>
      requestJson<User>("/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      }),
    onSuccess: (user, patch) => {
      writeCachedSession(user)
      queryClient.setQueryData(["session"], user)
      queryClient.invalidateQueries({ queryKey: ["session"] })
      // A changed major/home-campus makes the degree audit and the school-aware
      // Core audit stale. useMyGraduationProgress uses a fixed ["graduation-progress",
      // "me"] key (it no longer varies by degree id), so nothing else refetches it
      // on a degree change — invalidate it here. Scope to those two fields so the
      // routine onboardingStep writes fired on every tour step don't refetch the
      // heavy audits mid-showcase.
      if (patch.major !== undefined || patch.homeCampus !== undefined) {
        queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
        queryClient.invalidateQueries({ queryKey: ["graduation-core"] })
      }
    },
  })
}
