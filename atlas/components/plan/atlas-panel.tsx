"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Plus, Sparkles, Undo2, X } from "lucide-react"

import { Bubble } from "@/atlas/components/advisor-tab"
import { ADVISOR_NAME, type AgentStep, describePendingWrite } from "@/atlas/components/advisor/shared"
import { useAdvisorRun } from "@/atlas/components/advisor/use-advisor-run"
import { AgentPlan } from "@/atlas/components/ui/agent-plan"
import { PromptInputBox } from "@/atlas/components/ui/ai-prompt-box"
import { BottomSheet } from "@/atlas/components/ui/bottom-sheet"
import { capture } from "@/atlas/lib/analytics"
import { useAdvisorFeedback, useReplaceDegreePlan, type DegreePlan, type PlannedCourseInput } from "@/atlas/lib/api"
import { QUERY_KEYS } from "@/atlas/lib/api/keys"
import type { AppTheme } from "@/atlas/lib/theme"

export const ATLAS_PANEL_WIDTH = 420

const SUGGESTIONS = [
  "Plan my remaining semesters so I graduate on time",
  "Add the courses I still need for my minor",
  "Balance my plan so no semester is too heavy",
]

/** Counts of what one update_plan result applied, for analytics. */
export function appliedCounts(result: unknown): { added: number; removed: number; moved: number } | null {
  const applied = (result as { applied?: unknown })?.applied
  if (!Array.isArray(applied)) return null
  const count = (verb: string) => applied.filter((line) => typeof line === "string" && line.startsWith(verb)).length
  return { added: count("added "), removed: count("removed "), moved: count("moved ") }
}

/**
 * Atlas inside the Plan tab. Same conversation as the Advisor tab, but turns
 * are sent with surface "plan", which gives Atlas the update_plan tool.
 */
export function AtlasPlanPanel({
  onClose,
  isMobile,
  t,
}: {
  onClose: () => void
  isMobile: boolean
  t: AppTheme
}) {
  const queryClient = useQueryClient()
  const replacePlan = useReplaceDegreePlan()
  const advisorFeedback = useAdvisorFeedback()
  // The plan before the reply that is running, and whether that reply edited it.
  const snapshotRef = useRef<PlannedCourseInput[] | null>(null)
  const editedRef = useRef(false)
  const [undo, setUndo] = useState<PlannedCourseInput[] | null>(null)

  const onStep = useCallback((step: AgentStep) => {
    if (step.kind !== "tool_result" || step.name !== "update_plan") return
    const counts = appliedCounts(step.result)
    if (!counts) return
    editedRef.current = true
    capture("plan_atlas_changes", counts)
  }, [])

  const {
    turns, setTurns, input, setInput, planHandoff, setPlanHandoff,
    running, plan, streamingText, caughtDrafts, pending, answer, setAnswer, error, scrollRef,
    newChat, send: sendTurn, answerAsk, resolveConfirm, stop,
  } = useAdvisorRun({ surface: "plan", onStep })

  const send = useCallback(
    (message: string) => {
      if (!message.trim() || running) return
      const current = queryClient.getQueryData<DegreePlan>(QUERY_KEYS.degreePlan)
      snapshotRef.current = current
        ? current.courses.map(({ subject, number, year, term }) => ({ subject, number, year, term }))
        : null
      editedRef.current = false
      setUndo(null)
      sendTurn(message)
    },
    [running, queryClient, sendTurn],
  )

  // Offer one Undo per reply that changed the board.
  useEffect(() => {
    if (running || !editedRef.current) return
    editedRef.current = false
    setUndo(snapshotRef.current)
  }, [running])

  // A plan request handed over from the Advisor tab: send it here.
  useEffect(() => {
    if (!planHandoff || running || pending) return
    const text = planHandoff
    setPlanHandoff(null)
    send(text)
  }, [planHandoff, running, pending, setPlanHandoff, send])

  const undoChanges = async () => {
    if (!undo) return
    const restore = undo
    setUndo(null)
    try {
      await replacePlan.mutateAsync(restore)
      capture("plan_atlas_undo", { courses: restore.length })
    } catch {
      setUndo(restore)
    }
  }

  const submitFeedback = useCallback(
    (turnId: number, type: "up" | "down", reason?: string) => {
      const value = type === "up" ? 1 : -1
      advisorFeedback.mutate({ turnId, value, reason })
      setTurns((prev) => prev.map((turn) => (turn.turnId === turnId ? { ...turn, feedback: value } : turn)))
    },
    [advisorFeedback, setTurns],
  )

  const button = (onClick: () => void, label: string, icon: ReactNode, disabled = false) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      style={{
        width: 32, height: 32, borderRadius: 8, border: `1px solid ${t.border}`, background: t.bgRaised,
        color: t.textSec, display: "inline-flex", alignItems: "center", justifyContent: "center",
        cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1,
      }}
    >
      {icon}
    </button>
  )

  const thread = (
    <div ref={scrollRef} data-testid="atlas-plan-thread" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "4px 2px" }}>
      {turns.length === 0 && !running && !pending && (
        <div style={{ padding: "8px 2px" }}>
          <p style={{ margin: "0 0 12px", fontSize: 14, color: t.textSec, lineHeight: 1.5 }}>
            Ask {ADVISOR_NAME} to build or change your plan. Changes land on the board as you watch, and you can undo them.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                style={{
                  textAlign: "left", background: t.surface, border: `1px solid ${t.borderMed}`, borderRadius: 12,
                  padding: "9px 12px", fontSize: 13, color: t.textSec, cursor: "pointer", fontFamily: t.sans,
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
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
          isMobile
          onFeedback={submitFeedback}
        />
      ))}
      {running && <AgentPlan steps={plan} t={t} />}
      {running && (streamingText.trim() || caughtDrafts.length > 0) && (
        <Bubble role="assistant" content={streamingText} caughtDrafts={caughtDrafts} turnId={null} feedback={0} t={t} isMobile onFeedback={submitFeedback} />
      )}
      {undo && !running && (
        <button
          type="button"
          onClick={undoChanges}
          disabled={replacePlan.isPending}
          style={{
            display: "inline-flex", alignItems: "center", gap: 6, margin: "4px 0 8px", padding: "7px 12px",
            borderRadius: 999, border: `1px solid ${t.borderMed}`, background: t.surface, color: t.textPri,
            fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: t.sans,
          }}
        >
          <Undo2 size={14} /> Undo these plan changes
        </button>
      )}
      {pending?.kind === "ask_user" && !running && pending.options && pending.options.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "4px 0 8px" }}>
          {pending.options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => answerAsk(opt)}
              style={{
                background: t.accentBg, color: t.accentInk, border: `1px solid ${t.accent}`, borderRadius: 999,
                padding: "6px 14px", fontSize: 13, cursor: "pointer", fontFamily: t.sans,
              }}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
      {pending?.kind === "confirm" && !running && (
        <div style={{ background: t.surface, border: `1px solid ${t.borderMed}`, borderRadius: 16, padding: 12, margin: "4px 0 8px" }}>
          <p style={{ margin: "0 0 10px", fontSize: 14 }}>{describePendingWrite(pending)}</p>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={() => resolveConfirm(true)} style={{ background: t.accent, color: "#fff", border: "none", borderRadius: 8, padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
              Confirm
            </button>
            <button type="button" onClick={() => resolveConfirm(false)} style={{ background: "transparent", color: t.textSec, border: `1px solid ${t.borderMed}`, borderRadius: 8, padding: "7px 14px", fontSize: 13, cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <div role="alert" style={{ background: t.redBg, color: t.red, border: `1px solid ${t.red}`, borderRadius: 10, padding: "9px 11px", fontSize: 13, margin: "8px 0" }}>
          {error}
        </div>
      )}
    </div>
  )

  const composer = pending?.kind === "ask_user" ? (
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
  ) : pending ? null : (
    <PromptInputBox
      value={input}
      onValueChange={setInput}
      onSend={(text) => send(text)}
      placeholder={`Ask ${ADVISOR_NAME} to change your plan…`}
      disabled={running}
      isLoading={running}
      onStop={stop}
      maxHeight={140}
      t={t}
    />
  )

  if (isMobile) {
    return (
      <BottomSheet open title={`${ADVISOR_NAME} · Plan`} onClose={onClose} t={t} footer={composer}>
        <div style={{ display: "flex", flexDirection: "column", height: "55dvh" }}>{thread}</div>
      </BottomSheet>
    )
  }

  return (
    <aside
      aria-label={`${ADVISOR_NAME} plan assistant`}
      style={{
        position: "fixed", top: 0, right: 0, bottom: 0, width: ATLAS_PANEL_WIDTH, zIndex: 60,
        display: "flex", flexDirection: "column", background: t.bg, borderLeft: `1px solid ${t.border}`,
        boxShadow: "-12px 0 32px rgba(0,0,0,0.18)", fontFamily: t.sans, color: t.textPri,
      }}
    >
      <header style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 14px 12px", borderBottom: `1px solid ${t.border}` }}>
        <span style={{ width: 30, height: 30, borderRadius: 8, background: t.accentBg, color: t.accent, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          <Sparkles size={16} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 15, fontWeight: 800 }}>{ADVISOR_NAME}</span>
          <span style={{ display: "block", fontSize: 11, color: t.textMuted }}>Edits your plan live</span>
        </span>
        {button(newChat, "New chat", <Plus size={15} />, running)}
        {button(onClose, "Close", <X size={15} />)}
      </header>
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", padding: "8px 14px 0" }}>{thread}</div>
      <div style={{ padding: "10px 14px 14px", borderTop: `1px solid ${t.border}` }}>{composer}</div>
    </aside>
  )
}
