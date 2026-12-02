"use client"

import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { MessageSquare, Plus, Sparkles, ThumbsDown, ThumbsUp, Trash2, X } from "lucide-react"

import { useDark } from "@/atlas/hooks/use-dark"
import { useIsMobile } from "@/atlas/hooks/use-mobile"
import {
  type AdvisorRoadmap,
  type AdvisorSchedule,
  ADVISOR_NAME,
  type CourseFlag,
  type RecommendedCourse,
  describePendingWrite,
} from "@/atlas/components/advisor/shared"
import { capture } from "@/atlas/lib/analytics"
import { quotaBand, shouldReportQuotaBand } from "@/atlas/lib/quota-analytics"
import { courseCodesInMarkdownTables } from "@/atlas/components/advisor/markdown-detect"
import { CourseRecBoard } from "@/atlas/components/advisor/course-rec-board"
import { RoadmapBoard } from "@/atlas/components/advisor/roadmap-board"
import { CaughtDrafts } from "@/atlas/components/advisor/caught-drafts"
import { useAdvisorRun } from "@/atlas/components/advisor/use-advisor-run"
import { isPlanRequest } from "@/atlas/lib/plan-intent"
import { PromptInputBox } from "@/atlas/components/ui/ai-prompt-box"
import { AgentPlan } from "@/atlas/components/ui/agent-plan"
import { ReasoningPanel } from "@/atlas/components/ui/reasoning-panel"
import { useAdvisorConversations, useAdvisorFeedback, useAdvisorQuota, useBillingConfig, useDeleteConversation, useSession, type AdvisorConversation } from "@/atlas/lib/api"
import { announceSampleBlocked } from "@/atlas/lib/sample"
import Link from "next/link"
import type { AppTheme } from "@/atlas/lib/theme"
import { timeGreeting, formatResetDate, mergeCourseRefs, relativeTime } from "@/atlas/lib/advisor-history"

const SUGGESTIONS = [
  "What should I take next semester to stay on track?",
  "Which CS electives fit a machine-learning focus?",
  "Am I on track to graduate? What's left?",
]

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

// Image input is opt-in: only show the attach affordance when a vision model is
// configured (NEXT_PUBLIC_ADVISOR_IMAGES=true + GEMINI_API_KEY on the server).
const IMAGES_ENABLED = process.env.NEXT_PUBLIC_ADVISOR_IMAGES === "true"

export function AdvisorTab({ preview = false }: { preview?: boolean }) {
  const { data: session } = useSession()
  // A signed-out visitor on a shared sample sees a sample chat; asking opens sign-in.
  if (!preview && session?.sample) return <AdvisorPreview onAsk={announceSampleBlocked} />
  return preview ? <AdvisorPreview /> : <LiveAdvisorTab />
}

function AdvisorPreview({ onAsk }: { onAsk?: () => void } = {}) {
  const { t } = useDark()
  const isMobile = useIsMobile()
  const suggestions = [
    "What should I take next semester?",
    "Which electives fit machine learning?",
    "Am I on track to graduate?",
  ]
  return (
    <div style={{ height: "100%", minHeight: 560, background: t.bg, color: t.textPri, fontFamily: t.sans, display: "flex", overflow: "hidden" }}>
      {!isMobile && (
        <aside style={{ width: 260, borderRight: `1px solid ${t.border}`, background: t.surface, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 12px 12px" }}>
            <span style={{ width: 36, height: 36, borderRadius: 8, background: t.accentBg, color: t.accent, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Sparkles size={19} />
            </span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 16, fontWeight: 900, color: t.textPri, lineHeight: 1.1 }}>{ADVISOR_NAME}</span>
              <span style={{ display: "block", fontSize: 9, fontWeight: 900, color: t.textMuted, letterSpacing: "0.12em", textTransform: "uppercase" }}>AI assistant</span>
            </span>
          </div>
          <div style={{ padding: "0 12px 12px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", padding: "9px 12px", borderRadius: 8, background: t.accent, color: "#fff", fontSize: 13, fontWeight: 700 }}>
              <Plus size={15} /> New Chat
            </div>
          </div>
          <div style={{ fontSize: 10, fontWeight: 900, color: t.textMuted, letterSpacing: "0.09em", textTransform: "uppercase", padding: "5px 16px 8px" }}>
            Recent chats
          </div>
          {["Fall schedule plan", "Graduation check"].map((label) => (
            <div key={label} style={{ margin: "0 8px 4px", padding: "8px 10px", borderRadius: 8, display: "flex", alignItems: "center", gap: 8, color: t.textSec, fontSize: 13 }}>
              <MessageSquare size={14} /> {label}
            </div>
          ))}
        </aside>
      )}

      <main style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", background: t.bg }}>
        <div style={{ flex: 1, overflowY: "auto", padding: isMobile ? "18px 14px" : "24px" }}>
          <div style={{ maxWidth: 860, margin: "0 auto", display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ alignSelf: "flex-end", maxWidth: isMobile ? "90%" : "78%", background: t.accent, color: "#fff", borderRadius: 20, padding: "9px 13px", fontSize: 14 }}>
              Can you help me plan next semester?
            </div>
            <div style={{ alignSelf: "flex-start", maxWidth: isMobile ? "90%" : "92%", background: t.surface, border: `1px solid ${t.border}`, borderRadius: 20, boxShadow: t.shadowCard, padding: "9px 13px", fontSize: 14, lineHeight: 1.5 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
                <span style={{ width: 24, height: 24, borderRadius: 999, background: t.accentBg, color: t.accent, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <Sparkles size={14} />
                </span>
                <span style={{ fontSize: 12, fontWeight: 800, color: t.textSec }}>{ADVISOR_NAME}</span>
              </div>
              {onAsk
                ? "Based on your transcript and degree audit, I'd finish your remaining major requirements first, then add electives that fit around them. I can also build a conflict-free schedule."
                : "Based on your transcript and degree audit, start with Data Structures, Discrete I, and one Core class. I can also build a conflict-free schedule."}
            </div>
          </div>
        </div>
        <div style={{ borderTop: `1px solid ${t.border}`, background: t.surface, padding: isMobile ? 12 : 16 }}>
          <div style={{ maxWidth: 860, margin: "0 auto" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              {suggestions.map((s) => (
                <span
                  key={s}
                  role={onAsk ? "button" : undefined}
                  tabIndex={onAsk ? 0 : undefined}
                  onClick={onAsk}
                  onKeyDown={onAsk ? (e) => { if (e.key === "Enter" || e.key === " ") onAsk() } : undefined}
                  style={{ border: `1px solid ${t.border}`, background: t.bgRaised, borderRadius: 999, padding: "7px 10px", color: t.textSec, fontSize: 12, fontWeight: 700, cursor: onAsk ? "pointer" : undefined }}
                >
                  {s}
                </span>
              ))}
            </div>
            <div
              role={onAsk ? "button" : undefined}
              tabIndex={onAsk ? 0 : undefined}
              onClick={onAsk}
              onKeyDown={onAsk ? (e) => { if (e.key === "Enter" || e.key === " ") onAsk() } : undefined}
              style={{ minHeight: 46, border: `1px solid ${t.border}`, background: t.bgRaised, borderRadius: 14, display: "flex", alignItems: "center", padding: "0 14px", color: t.textMuted, fontSize: 13, cursor: onAsk ? "text" : undefined }}
            >
              {onAsk ? "Sign in to ask Atlas about your own degree." : "Ask about courses, prerequisites, graduation, and multi-semester plans."}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

function LiveAdvisorTab() {
  const { t } = useDark()
  const isMobile = useIsMobile()
  const router = useRouter()
  const advisorFeedback = useAdvisorFeedback()
  const sessionQuery = useSession()
  const user = sessionQuery.data
  // The run engine and the conversation are shared with the Plan tab panel;
  // turns + input live in a layout-level context so the chat survives tab
  // navigation (this component unmounts on every route change).
  const {
    turns, setTurns, input, setInput, pendingSubmit, setPendingSubmit, activeConversationId, setPlanHandoff,
    running, plan, streamingText, caughtDrafts, reasoningText, reasoningSeconds, pending, answer, setAnswer, error, scrollRef,
    newChat, selectConversation, send: sendTurn, answerAsk, resolveConfirm, stop,
  } = useAdvisorRun()
  const { data: conversations } = useAdvisorConversations()
  // Current monthly prompt quota, shown under the composer + refreshed each turn.
  const { data: quota } = useAdvisorQuota()

  // Whether the monthly cap is ever a real constraint. Reported only on the way
  // into `low` or `exhausted`, once per page session — the quota refetches on a
  // 30s stale time, so reporting the resting state would be pure volume.
  //
  // This exists to settle a product question with data rather than intuition:
  // an offer to earn more messages is only worth building if students run out,
  // and today's replayed usage says the heaviest one sends about 7 a month
  // against a cap of 10.
  useEffect(() => {
    if (!quota) return
    const band = quotaBand(quota)
    if (!shouldReportQuotaBand(band)) return
    capture("advisor_quota_band", {
      band,
      tier: quota.tier,
      limit: quota.limit,
      used: quota.used,
      remaining: quota.remaining,
    })
  }, [quota])
  const sessionResolved = !sessionQuery.isLoading && !sessionQuery.isFetching
  const { data: billing } = useBillingConfig(sessionResolved)
  const deleteConversation = useDeleteConversation()

  const removeConversation = useCallback(
    (id: number) => {
      deleteConversation.mutate(id)
      if (id === activeConversationId) newChat()
    },
    [deleteConversation, activeConversationId, newChat],
  )

  // A plan request moves to the Plan tab, where Atlas can edit the board; the
  // panel there sends it on the same conversation.
  const send = useCallback(
    (message: string, image?: string) => {
      const text = message.trim()
      if (!image && !running && isPlanRequest(text)) {
        capture("advisor_plan_handoff", { conversation_kind: activeConversationId == null ? "new" : "continuation" })
        setInput("")
        setPlanHandoff(text)
        router.push("/plan")
        return
      }
      sendTurn(message, image)
    },
    [running, activeConversationId, setInput, setPlanHandoff, router, sendTurn],
  )

  useEffect(() => {
    if (!pendingSubmit || running || pending) return
    const text = input.trim()
    setPendingSubmit(false)
    if (text) send(text)
  }, [pendingSubmit, running, pending, input, send, setPendingSubmit])

  // Record feedback for the answer the inline row is attached to (👎 may carry a note).
  const submitFeedback = useCallback(
    (turnId: number, type: "up" | "down", reason?: string) => {
      const value = type === "up" ? 1 : -1
      advisorFeedback.mutate({ turnId, value, reason })
      setTurns((prev) => prev.map((turn) => (turn.turnId === turnId ? { ...turn, feedback: value } : turn)))
    },
    [advisorFeedback, setTurns],
  )

  const empty = turns.length === 0 && !running && !pending

  // Wrap the chat area with the conversation sidebar (desktop: in-flow column;
  // mobile: a toggleable overlay so the chat keeps full width/height).
  const withSidebar = (content: ReactNode) => (
    <div
      style={{
        position: "relative",
        display: "flex",
        height: "calc(100dvh - 76px)",
        fontFamily: t.sans,
        color: t.textPri,
      }}
    >
      <ConversationSidebar
        conversations={conversations ?? []}
        activeId={activeConversationId}
        onSelect={selectConversation}
        onNew={newChat}
        onDelete={removeConversation}
        deletingId={deleteConversation.isPending ? (deleteConversation.variables ?? null) : null}
        deleteFailedId={deleteConversation.isError ? (deleteConversation.variables ?? null) : null}
        isMobile={isMobile}
        t={t}
      />
      <div style={{ flex: 1, minWidth: 0, height: "100%" }}>{content}</div>
    </div>
  )

  // Compute the greeting after mount so server- and client-rendered HTML match
  // (the time-of-day depends on the viewer's clock, not the server's).
  const [greeting, setGreeting] = useState<string | null>(null)
  useEffect(() => setGreeting(timeGreeting(new Date())), [])
  const firstName = user?.name?.trim().split(/\s+/)[0] || null

  // "N of M advisor messages left this month" under the composer. Hidden for
  // unlimited (allowlisted) accounts, which report a null limit.
  const exhausted = quota?.remaining === 0
  // Offer Pro only at the moment it matters (quota spent) and only when sales
  // are live and the user isn't already Pro. Gated off until PRO_SALES_ENABLED.
  const showUpgradeAtWall =
    exhausted && !!billing?.upgradeAvailable && user?.plan === "free"
  const quotaLine =
    quota && quota.limit != null && quota.remaining != null ? (
      <div style={{ textAlign: "center", margin: "8px 0 0" }}>
        <p
          style={{
            fontSize: 12,
            color: exhausted ? t.red : t.textMuted,
            margin: 0,
          }}
        >
          {exhausted
            ? `You've used all ${quota.limit} advisor messages this month. Resets ${formatResetDate(quota.resetsAt)}.`
            : `${quota.remaining} of ${quota.limit} advisor messages left this month${quota.tier === "tester" ? " · tester" : ""}.`}
        </p>
        {showUpgradeAtWall && (
          <Link
            href="/pro"
            style={{
              display: "inline-block",
              marginTop: 6,
              fontSize: 12,
              fontWeight: 800,
              color: t.accent,
              textDecoration: "none",
            }}
          >
            Upgrade to Atlas Pro for 100 messages a month →
          </Link>
        )}
      </div>
    ) : null

  // Empty state: a centered hero with the greeting + a prompt box. Once the
  // conversation starts (turns/running/pending), the box drops to the bottom.
  if (empty) {
    return withSidebar(
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          height: "100%",
          maxWidth: 720,
          margin: "0 auto",
          padding: isMobile ? "12px 16px" : "20px 24px",
          fontFamily: t.sans,
          color: t.textPri,
        }}
      >
        <div style={{ width: "100%", maxWidth: 640 }}>
          <h1 style={{ fontSize: isMobile ? 24 : 30, fontWeight: 700, margin: 0, textAlign: "center", letterSpacing: "-0.01em" }}>
            {(greeting ?? "Hello") + (firstName ? `, ${firstName}` : "")} 👋
          </h1>
          <p style={{ fontSize: 15, color: t.textSec, margin: "8px 0 22px", textAlign: "center" }}>
            I'm {ADVISOR_NAME}. How can I help you today?
          </p>

          <PromptInputBox
            value={input}
            onValueChange={setInput}
            onSend={(text, image) => send(text, image)}
            placeholder={`Ask ${ADVISOR_NAME}…`}
            imagesEnabled={IMAGES_ENABLED}
            disabled={running}
            isLoading={running}
            onStop={stop}
            autoFocus
            t={t}
          />

          {quotaLine}

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: 16 }}>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                style={{
                  textAlign: "left",
                  background: t.surface,
                  border: `1px solid ${t.borderMed}`,
                  borderRadius: 999,
                  padding: "7px 14px",
                  fontSize: 13,
                  color: t.textSec,
                  cursor: "pointer",
                  fontFamily: t.sans,
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return withSidebar(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        maxWidth: 820,
        margin: "0 auto",
        padding: isMobile ? "12px 12px 0" : "20px 24px 0",
        fontFamily: t.sans,
        color: t.textPri,
      }}
    >
      <style>{`
        @keyframes advPulse { 0%,100% { opacity: .4 } 50% { opacity: 1 } }
      `}</style>

      <header style={{ paddingBottom: 12, borderBottom: `1px solid ${t.border}`, marginBottom: 12 }}>
        <p style={{ margin: 0, color: t.accent, fontSize: 11, fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase" }}>AI advisor</p>
        <h1 style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", color: t.textPri, margin: "4px 0 0" }}>
          <Sparkles size={20} color={t.accent} />
          Meet {ADVISOR_NAME}, your AI advisor.
        </h1>
        <p style={{ fontSize: 13, color: t.textMuted, margin: "2px 0 0" }}>
          Ask about courses, prerequisites, graduation, and multi-semester plans. Grounded in your record.
        </p>
      </header>

      <div ref={scrollRef} style={{ flex: 1, overflowY: "auto", paddingRight: 4 }}>
        {turns.map((turn, i) => (
          <Bubble
            key={i}
            role={turn.role}
            content={turn.content}
            courses={turn.courses}
            flags={turn.flags}
            caughtDrafts={turn.caughtDrafts}
            roadmap={turn.roadmap}
            schedule={turn.schedule}
            turnId={turn.turnId ?? null}
            feedback={turn.feedback ?? 0}
            t={t}
            isMobile={isMobile}
            onFeedback={submitFeedback}
          />
        ))}

        <ReasoningPanel
          text={reasoningText}
          streaming={running}
          seconds={running ? null : reasoningSeconds}
          t={t}
        />

        {running && <AgentPlan steps={plan} t={t} />}

        {running && (streamingText.trim() || caughtDrafts.length > 0) && (
          <Bubble
            role="assistant"
            content={streamingText}
            caughtDrafts={caughtDrafts}
            turnId={null}
            feedback={0}
            t={t}
            isMobile={isMobile}
            onFeedback={submitFeedback}
          />
        )}

        {pending?.kind === "ask_user" && !running && (
          <div style={{ margin: "4px 0 8px" }}>
            <div style={{ color: t.textSec, fontSize: 12, marginBottom: 8 }}>
              Choose an option or type your own answer below.
            </div>
            {pending.options && pending.options.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                {pending.options.map((opt) => (
                  <button
                    key={opt}
                    onClick={() => answerAsk(opt)}
                    style={{
                      background: t.accentBg, color: t.accentInk,
                      border: `1px solid ${t.accent}`, borderRadius: 999,
                      padding: "6px 14px", fontSize: 13, cursor: "pointer", fontFamily: t.sans,
                    }}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
            <PromptInputBox
              value={answer}
              onValueChange={setAnswer}
              onSend={(text) => answerAsk(text)}
              placeholder="Type your answer…"
              disabled={running}
              isLoading={running}
              onStop={stop}
              t={t}
            />
          </div>
        )}

        {pending?.kind === "confirm" && !running && (
          <div
            style={{
              background: t.surface, border: `1px solid ${t.borderMed}`,
              borderRadius: 20, padding: 14, margin: "4px 0 8px",
            }}
          >
            <p style={{ margin: "0 0 10px", fontSize: 14 }}>{describePendingWrite(pending)}</p>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => resolveConfirm(true)}
                style={{
                  background: t.accent, color: "#fff", border: "none", borderRadius: 8,
                  padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: t.sans,
                }}
              >
                Confirm
              </button>
              <button
                onClick={() => resolveConfirm(false)}
                style={{
                  background: "transparent", color: t.textSec, border: `1px solid ${t.borderMed}`,
                  borderRadius: 8, padding: "8px 16px", fontSize: 13, cursor: "pointer", fontFamily: t.sans,
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {error && (
          <div
            style={{
              background: t.redBg, color: t.red, border: `1px solid ${t.red}`,
              borderRadius: 10, padding: "10px 12px", fontSize: 13, margin: "8px 0",
            }}
          >
            {error}
          </div>
        )}
      </div>

      {!pending && (
        <div style={{ padding: "10px 0 14px", marginTop: 8 }}>
          <PromptInputBox
            value={input}
            onValueChange={setInput}
            onSend={(text, image) => send(text, image)}
            placeholder={`Ask ${ADVISOR_NAME}…`}
            imagesEnabled={IMAGES_ENABLED}
            disabled={running}
            isLoading={running}
            onStop={stop}
            t={t}
          />
          {quotaLine}
        </div>
      )}
    </div>
  )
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

/** Sidebar listing past chat sessions. Desktop: an in-flow left column. Mobile:
 *  a floating toggle that opens a slide-over (kept out of layout flow so the
 *  chat keeps full width/height). */
function ConversationSidebar({
  conversations, activeId, onSelect, onNew, onDelete, deletingId, deleteFailedId, isMobile, t,
}: {
  conversations: AdvisorConversation[]
  activeId: number | null
  onSelect: (id: number) => void
  onNew: () => void
  onDelete: (id: number) => void
  /** Conversation id currently being deleted, if any — disables just that row. */
  deletingId: number | null
  /** Conversation id whose last delete attempt failed — flashes an error hint. */
  deleteFailedId: number | null
  isMobile: boolean
  t: AppTheme
}) {
  const [open, setOpen] = useState(false)

  const header = (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 12px 12px" }}>
      <span style={{ width: 36, height: 36, borderRadius: 8, background: t.accentBg, color: t.accent, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Sparkles size={19} />
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 16, fontWeight: 900, color: t.textPri, lineHeight: 1.1 }}>{ADVISOR_NAME}</span>
        <span style={{ display: "block", fontSize: 9, fontWeight: 900, color: t.textMuted, letterSpacing: "0.12em", textTransform: "uppercase" }}>AI assistant</span>
      </span>
    </div>
  )

  const newBtn = (
    <button
      onClick={() => { onNew(); setOpen(false) }}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
        width: "100%", padding: "9px 12px", borderRadius: 8,
        border: "none", background: t.accent, color: "#fff",
        fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: t.sans,
      }}
    >
      <Plus size={15} /> New Chat
    </button>
  )

  const list = (
    <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "0 8px 12px" }}>
      <div style={{ fontSize: 10, fontWeight: 900, color: t.textMuted, letterSpacing: "0.09em", textTransform: "uppercase", padding: "5px 8px 8px" }}>
        Recent chats
      </div>
      {conversations.length === 0 ? (
        <p style={{ fontSize: 12, color: t.textMuted, padding: "6px 8px" }}>No saved chats yet.</p>
      ) : (
        conversations.map((c) => {
          const isActive = c.id === activeId
          return (
            <div
              key={c.id}
              onClick={() => { onSelect(c.id); setOpen(false) }}
              style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "8px 10px", marginBottom: 2, borderRadius: 8, cursor: "pointer",
                background: isActive ? t.accentBg : "transparent",
                border: `1px solid ${isActive ? t.borderMed : "transparent"}`,
              }}
            >
              <MessageSquare size={14} style={{ flexShrink: 0, color: t.textMuted }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span
                  style={{
                    display: "block", fontSize: 13,
                    color: isActive ? t.textPri : t.textSec,
                    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  }}
                >
                  {c.title || "Untitled chat"}
                </span>
                <span style={{ display: "block", fontSize: 10, color: t.textMuted, marginTop: 1 }}>
                  {deleteFailedId === c.id ? (
                    <span style={{ color: t.red, fontWeight: 700 }}>Couldn’t delete. Try again</span>
                  ) : (
                    relativeTime(c.updatedAt)
                  )}
                </span>
              </span>
              <button
                onClick={(e) => { e.stopPropagation(); onDelete(c.id) }}
                disabled={deletingId === c.id}
                aria-label={deletingId === c.id ? "Deleting…" : "Delete chat"}
                title={deletingId === c.id ? "Deleting…" : "Delete chat"}
                style={{
                  flexShrink: 0, border: "none", background: "transparent",
                  cursor: deletingId === c.id ? "default" : "pointer",
                  color: t.textMuted, display: "flex", padding: 2,
                  opacity: deletingId === c.id ? 0.4 : 1,
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          )
        })
      )}
    </div>
  )

  if (!isMobile) {
    return (
      <aside
        style={{
          width: 244, flexShrink: 0, height: "100%",
          borderRight: `1px solid ${t.border}`, background: t.bgRaised,
          display: "flex", flexDirection: "column",
        }}
      >
        {header}
        <div style={{ padding: "0 12px 14px" }}>{newBtn}</div>
        {list}
      </aside>
    )
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Chats"
        title="Chats"
        style={{
          position: "absolute", top: 10, right: 10, zIndex: 5,
          width: 44, height: 44, borderRadius: 10,
          border: `1px solid ${t.borderMed}`, background: t.surface, color: t.textPri,
          display: "flex", alignItems: "center", justifyContent: "center",
          cursor: "pointer", boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
        }}
      >
        <MessageSquare size={16} />
      </button>
      {open && (
        <div
          onClick={() => setOpen(false)}
          style={{ position: "absolute", inset: 0, zIndex: 20, background: "rgba(0,0,0,0.4)" }}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 270, maxWidth: "82%", height: "100%", background: t.bgRaised,
              borderRight: `1px solid ${t.border}`, display: "flex", flexDirection: "column",
              boxShadow: "0 0 30px rgba(0,0,0,0.25)",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", paddingRight: 8 }}>
              {header}
              <button onClick={() => setOpen(false)} aria-label="Close" style={{ border: "none", background: "transparent", cursor: "pointer", color: t.textMuted, display: "flex", width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: "0 12px 14px" }}>{newBtn}</div>
            {list}
          </aside>
        </div>
      )}
    </>
  )
}

