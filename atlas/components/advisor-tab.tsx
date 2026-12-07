"use client"

import { useEffect, useState, type ComponentType } from "react"
import { Sparkles, ThumbsDown, ThumbsUp } from "lucide-react"

import { useDark } from "@/atlas/hooks/use-dark"
import {
  type AdvisorRoadmap,
  type AdvisorSchedule,
  ADVISOR_NAME,
  type CourseFlag,
  type RecommendedCourse
} from "@/atlas/components/advisor/shared"
import { courseCodesInMarkdownTables } from "@/atlas/components/advisor/markdown-detect"
import { CourseRecBoard } from "@/atlas/components/advisor/course-rec-board"
import { RoadmapBoard } from "@/atlas/components/advisor/roadmap-board"
import { CaughtDrafts } from "@/atlas/components/advisor/caught-drafts"
import type { AppTheme } from "@/atlas/lib/theme"
import { mergeCourseRefs } from "@/atlas/lib/advisor-history"
type AdvisorMarkdownProps = { content: string; t: AppTheme; isMobile: boolean }

function PlainMarkdownFallback({ content, t }: Pick<AdvisorMarkdownProps, "content" | "t">) {
  return (
    <div style={{ whiteSpace: "pre-wrap", fontSize: 14, lineHeight: 1.55, color: t.textPri }}>
      {content}
    </div>
  )
}

function AdvisorMarkdown(props: AdvisorMarkdownProps) {
  const [Markdown, setMarkdown] = useState<ComponentType<AdvisorMarkdownProps> | null>(null)

  useEffect(() => {
    let cancelled = false
    void import("@/atlas/components/advisor/markdown").then((m) => {
      if (!cancelled) setMarkdown(() => m.AdvisorMarkdown)
    })
    return () => { cancelled = true }
  }, [])

  if (!Markdown) return <PlainMarkdownFallback content={props.content} t={props.t} />
  return <Markdown {...props} />
}

export function Bubble({
  role, content, courses, flags, caughtDrafts, roadmap, schedule, turnId, feedback, t, isMobile, onFeedback,
}: {
  role: "user" | "assistant"
  content: string
  courses?: RecommendedCourse[]
  flags?: CourseFlag[]
  caughtDrafts?: string[]
  roadmap?: AdvisorRoadmap | null
  schedule?: AdvisorSchedule | null
  // Required (not optional): a missing turnId silently hid the whole feedback
  // row, and optional props let that ship typecheck-clean. Required → the
  // omission is now a compile error.
  turnId: number | null
  feedback: 1 | -1 | 0
  t: ReturnType<typeof useDark>["t"]
  isMobile: boolean
  onFeedback: (turnId: number, type: "up" | "down", reason?: string) => void
}) {
  const isUser = role === "user"
  // Courses the answer already shows inline as cards (in a course table) — drop
  // them from the below "Recommended courses" board so it doesn't duplicate them.
  const inlineCodes = isUser ? null : courseCodesInMarkdownTables(content)
  const scheduleCourses = schedule?.sections.map((s) => ({ subject: s.subject, number: s.number })) ?? []
  const boardCoursesBase = inlineCodes
    ? courses?.filter((c) => !inlineCodes.has(`${c.subject}:${c.number}`))
    : courses
  const boardCourses = mergeCourseRefs(boardCoursesBase ?? [], scheduleCourses)
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: isUser ? "flex-end" : "flex-start", margin: "6px 0" }}>
      <div
        style={{
          maxWidth: isMobile ? "90%" : isUser ? "78%" : "92%",
          background: isUser ? t.accent : t.surface,
          color: isUser ? "#fff" : t.textPri,
          border: isUser ? "none" : `1px solid ${t.border}`,
          borderRadius: 20,
          boxShadow: t.shadowCard,
          padding: "9px 13px",
          fontSize: 14,
          lineHeight: 1.5,
          whiteSpace: isUser ? "pre-wrap" : "normal",
          wordBreak: "break-word",
        }}
      >
        {isUser ? content : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
              <span style={{ width: 24, height: 24, borderRadius: 999, background: t.accentBg, color: t.accent, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Sparkles size={14} />
              </span>
              <span style={{ fontSize: 12, fontWeight: 800, color: t.textSec }}>{ADVISOR_NAME}</span>
            </div>
            {caughtDrafts && <CaughtDrafts drafts={caughtDrafts} t={t} isMobile={isMobile} />}
            <AdvisorMarkdown content={content} t={t} isMobile={isMobile} />
          </>
        )}
        {!isUser && roadmap && roadmap.terms.length > 0 && <RoadmapBoard roadmap={roadmap} t={t} />}
        {!isUser && boardCourses.length > 0 && <CourseRecBoard codes={boardCourses} schedule={schedule} flags={flags} t={t} isMobile={isMobile} />}
      </div>
      {!isUser && turnId != null && (
        <InlineFeedbackRow
          t={t}
          turnId={turnId}
          feedback={feedback}
          onFeedback={onFeedback}
        />
      )}
    </div>
  )
}

function InlineFeedbackRow({
  t, turnId, feedback, onFeedback,
}: {
  t: AppTheme
  turnId: number
  feedback: 1 | -1 | 0
  onFeedback: (turnId: number, type: "up" | "down", reason?: string) => void
}) {
  // A 👎 records the negative vote immediately (symmetric with 👍), then offers
  // an optional note. The feedback endpoint upserts by turn id, so submitting a
  // note just overwrites the same row — it never double-records, and the vote
  // sticks even if the student closes the note without writing anything.
  const [noteOpen, setNoteOpen] = useState(false)
  const [reason, setReason] = useState("")
  const submitted = feedback === 1 || feedback === -1

  if (noteOpen) {
    return (
      <div
        style={{
          marginTop: 8,
          maxWidth: 420,
          width: "100%",
          border: `1px solid ${t.border}`,
          borderRadius: 10,
          background: t.surface,
          padding: 10,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, color: t.textPri, marginBottom: 8 }}>
          Thanks. Anything we could improve?{" "}
          <span style={{ fontWeight: 400, color: t.textMuted }}>(optional)</span>
        </div>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          placeholder="Optional note"
          style={{
            width: "100%",
            boxSizing: "border-box",
            resize: "vertical",
            borderRadius: 8,
            border: `1px solid ${t.border}`,
            background: t.bgRaised,
            color: t.textPri,
            fontFamily: t.sans,
            fontSize: 13,
            padding: "8px 10px",
            outline: "none",
          }}
        />
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
          <button
            type="button"
            onClick={() => setNoteOpen(false)}
            style={{ border: `1px solid ${t.borderMed}`, background: "transparent", color: t.textSec, borderRadius: 8, padding: "6px 10px", fontSize: 12, cursor: "pointer" }}
          >
            Done
          </button>
          <button
            type="button"
            disabled={!reason.trim()}
            onClick={() => { onFeedback(turnId, "down", reason); setNoteOpen(false) }}
            style={{ border: "none", background: t.accent, color: "#fff", borderRadius: 8, padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: reason.trim() ? "pointer" : "default", opacity: reason.trim() ? 1 : 0.5 }}
          >
            Submit note
          </button>
        </div>
      </div>
    )
  }

  if (submitted) {
    return (
      <div style={{ marginTop: 6, fontSize: 12, color: t.textMuted }}>
        Thanks for the feedback.
      </div>
    )
  }

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, color: t.textMuted }}>
      <span style={{ fontSize: 12 }}>Was this helpful?</span>
      <button
        type="button"
        aria-label="Thumbs up"
        onClick={() => onFeedback(turnId, "up")}
        style={{ border: `1px solid ${t.border}`, background: t.surface, color: t.green, borderRadius: 8, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
      >
        <ThumbsUp size={14} />
      </button>
      <button
        type="button"
        aria-label="Thumbs down"
        onClick={() => { onFeedback(turnId, "down"); setNoteOpen(true) }}
        style={{ border: `1px solid ${t.border}`, background: t.surface, color: t.red, borderRadius: 8, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
      >
        <ThumbsDown size={14} />
      </button>
    </div>
  )
}
