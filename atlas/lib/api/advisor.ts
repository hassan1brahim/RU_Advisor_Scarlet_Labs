// Advisor conversation history and answer feedback.
//
// Re-exported from ./index.

import { useQuery, useMutation } from "@tanstack/react-query"
import type { AdvisorRoadmap, AdvisorSchedule } from "@/atlas/components/advisor/shared"
import { requestJson } from "./client"
import { QUERY_KEYS } from "./keys"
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

// The turns of one chat session (oldest first). Disabled until an id is given.
export function useAdvisorConversationTurns(conversationId: number | null) {
  return useQuery<AdvisorHistoryTurn[]>({
    queryKey: QUERY_KEYS.advisorConversationTurns(conversationId ?? 0),
    queryFn: () =>
      requestJson<AdvisorHistoryTurn[]>(`/advisor/conversations/${conversationId}/turns`),
    enabled: conversationId != null,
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
