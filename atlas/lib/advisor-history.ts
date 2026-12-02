/**
 * Advisor tab helpers: rebuilding turns from history, merging course refs, and time labels.
 * Moved verbatim out of advisor-tab.tsx (#813).
 */
import { type RecommendedCourse } from "@/atlas/components/advisor/shared"
import { type Turn } from "@/atlas/components/advisor/chat-context"
import { type AdvisorHistoryTurn } from "@/atlas/lib/api"

/** Time-of-day greeting for the empty-state hero. */
export function timeGreeting(d: Date): string {
  const h = d.getHours()
  if (h >= 5 && h < 12) return "Good morning"
  if (h >= 12 && h < 17) return "Good afternoon"
  return "Good evening"
}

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

/** ISO instant → short UTC date for the quota reset note, e.g. "Jul 24". */
export function formatResetDate(iso: string | null): string {
  if (!iso) return ""
  return new Date(iso).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" })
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

export function relativeTime(iso: string): string {
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return ""
  const diff = Date.now() - t
  if (diff < 60_000) return "Just now"
  const mins = Math.floor(diff / 60_000)
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  if (hours < 24 * 7) return `${Math.floor(hours / 24)}d ago`
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" })
}
