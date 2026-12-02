// Atlas conversations, turns, quota, referral and feedback.
//
// Split out of the 2,796-line lib/api.ts (#645). Re-exported from ./index,
// so no import path outside this directory changes.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { AdvisorRoadmap, AdvisorSchedule } from "@/atlas/components/advisor/shared"
import { requestJson } from "./client"
import { QUERY_KEYS } from "./keys"
import { useSession } from "./auth"

// A saved advisor chat session (sidebar entry).
export interface AdvisorConversation {
  id: number
  title: string | null
  createdAt: string
  updatedAt: string
}

// One saved advisor turn (a question + the agent's answer) within a session,
// for rehydrating a conversation when it's opened.
export interface AdvisorHistoryTurn {
  turnId: number
  userText: string
  responseText: string
  status: string
  feedback: number
  courses: { subject: string; number: string }[]
  roadmap?: AdvisorRoadmap | null
  caughtDrafts?: string[]
  schedule?: AdvisorSchedule | null
  createdAt: string
}

// The signed-in user's chat sessions (most recently updated first). Gated on
// session so logged-out visitors don't fire a 401.
export function useAdvisorConversations() {
  const { data: session } = useSession()
  return useQuery<AdvisorConversation[]>({
    queryKey: QUERY_KEYS.advisorConversations,
    queryFn: () => requestJson<AdvisorConversation[]>("/advisor/conversations"),
    enabled: !!session,
  })
}

// The turns of one chat session (oldest first). Disabled until an id is given.
export function useAdvisorConversationTurns(conversationId: number | null) {
  return useQuery<AdvisorHistoryTurn[]>({
    queryKey: QUERY_KEYS.advisorConversationTurns(conversationId ?? 0),
    queryFn: () =>
      requestJson<AdvisorHistoryTurn[]>(`/advisor/conversations/${conversationId}/turns`),
    enabled: conversationId != null,
  })
}

// The signed-in user's current monthly advisor prompt quota (GET /advisor/quota).
// `limit`/`remaining`/`resetsAt` are null for allowlisted (unlimited) accounts.
export interface AdvisorQuota {
  tier: string
  limit: number | null
  used: number
  remaining: number | null
  resetsAt: string | null
}

export interface ReferralStats {
  code: string
  joined: number
  credited: number
  bonusPerReferral: number
  cap: number
  bonusEarned: number
}

export function useReferral(enabled = true) {
  const { data: session } = useSession()
  return useQuery<ReferralStats>({
    queryKey: QUERY_KEYS.referral,
    queryFn: () => requestJson<ReferralStats>("/referral"),
    enabled: !!session && enabled,
  })
}

export function useAdvisorQuota() {
  const { data: session } = useSession()
  return useQuery<AdvisorQuota>({
    queryKey: QUERY_KEYS.advisorQuota,
    queryFn: () => requestJson<AdvisorQuota>("/advisor/quota"),
    enabled: !!session,
    staleTime: 30 * 1000,
  })
}

// Delete a chat session (and its turns). Invalidates the sidebar list.
export function useDeleteConversation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (conversationId: number) =>
      requestJson<{ ok: boolean }>(`/advisor/conversations/${conversationId}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.advisorConversations })
    },
  })
}

// Rate a logged advisor turn (👍 = 1, 👎 = -1, 0 clears). No-op server-side if
// the turn wasn't logged / isn't the user's, so it's safe to fire optimistically.
export function useAdvisorFeedback() {
  return useMutation({
    mutationFn: ({ turnId, value, reason }: { turnId: number; value: 1 | -1 | 0; reason?: string }) =>
      requestJson<{ ok: boolean }>(`/advisor/turns/${turnId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value, reason }),
      }),
  })
}
