/**
 * Advisor tab helpers: rebuilding turns from history, merging course refs, and time labels.
 */
import { type RecommendedCourse } from "@/atlas/components/advisor/shared"
import { type Turn } from "@/atlas/components/advisor/chat-context"
import { type AdvisorHistoryTurn } from "@/atlas/lib/api"

/** Expand a saved session's turns into the flat user/assistant bubble list. */
export function turnsFromHistory(history: AdvisorHistoryTurn[]): Turn[] {
  const out: Turn[] = []
  for (const h of history) {
    out.push({ role: "user", content: h.userText })
    out.push({
      role: "assistant",
      content: h.responseText,
      courses: h.courses,
      roadmap: h.roadmap,
      caughtDrafts: h.caughtDrafts,
      schedule: h.schedule,
      turnId: h.turnId,
      feedback: h.feedback === 1 || h.feedback === -1 ? h.feedback : 0,
    })
  }
  return out
}

export function mergeCourseRefs(a: RecommendedCourse[], b: RecommendedCourse[]): RecommendedCourse[] {
  const seen = new Set<string>()
  const out: RecommendedCourse[] = []
  for (const c of [...a, ...b]) {
    const key = `${c.subject}:${c.number}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(c)
  }
  return out
}
