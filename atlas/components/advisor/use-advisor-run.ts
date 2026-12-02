"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"

import { errorMessage } from "@/atlas/lib/error-message"
import {
  type AgentStep,
  type ChatSurface,
  type PendingAction,
  type Terminal,
  joinProse,
  noDashes,
  stripProgressNarration,
  stepLabel,
  streamAdvisor,
} from "@/atlas/components/advisor/shared"
import { useChatState } from "@/atlas/components/advisor/chat-context"
import type { PlanStep } from "@/atlas/components/ui/agent-plan"
import { useAdvisorConversationTurns } from "@/atlas/lib/api"
import { QUERY_KEYS } from "@/atlas/lib/api/keys"
import { turnsFromHistory } from "@/atlas/lib/advisor-history"

// Abort a stream only after this long with no step/terminal event (watchdog for
// a hung connection). Healthy long runs keep resetting it; not a hard deadline.
const IDLE_MS = 90_000

/**
 * The advisor chat engine shared by the Advisor tab and the Plan tab panel:
 * streaming, pauses (ask_user / confirm) and the saved conversation. The
 * conversation itself lives in ChatProvider, so both surfaces show one thread.
 */
export function useAdvisorRun({
  surface = "advisor",
  onStep: onStepExtra,
}: { surface?: ChatSurface; onStep?: (step: AgentStep) => void } = {}) {
  const queryClient = useQueryClient()
  const chat = useChatState()
  const { turns, setTurns, setInput, activeConversationId, setActiveConversationId } = chat
  const { data: convTurns } = useAdvisorConversationTurns(activeConversationId)
  // Tracks which session's turns are currently in `turns`, so we load a session
  // once on open and never reclobber an in-progress send.
  const loadedConvRef = useRef<number | null>(null)
  const [running, setRunning] = useState(false)
  // Live agent activity for the "thinking" view: a tool_call appends an
  // in-progress row, its tool_result checks it off. Reset at the start of a run.
  const [plan, setPlan] = useState<PlanStep[]>([])
  // The assistant's answer as it streams in, token by token, before the terminal
  // payload lands and it becomes a saved turn. Reset each run; a tool_call clears
  // it (any text before a tool call was preamble, not the answer).
  const [streamingText, setStreamingText] = useState("")
  // Drafts the checker withdrew mid-run, shown behind one line above the live text.
  const [caughtDrafts, setCaughtDrafts] = useState<string[]>([])
  // The model's own reasoning for the turn in flight. Deliberately NOT cleared
  // by settle(): once the answer lands the student can still open the panel and
  // read how it got there. Cleared only when the NEXT run starts. It is never
  // persisted server-side, so it does not survive a reload.
  const [reasoningText, setReasoningText] = useState("")
  const [reasoningSeconds, setReasoningSeconds] = useState<number | null>(null)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [resumeToken, setResumeToken] = useState<string | null>(null)
  const [answer, setAnswer] = useState("")
  const [error, setError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const stoppedRef = useRef(false)
  const onStepExtraRef = useRef(onStepExtra)
  onStepExtraRef.current = onStepExtra

  useEffect(() => {
    const el = scrollRef.current
    el?.scrollTo?.({ top: el.scrollHeight, behavior: "smooth" })
  }, [turns, plan, pending, running])

  // Load the open session's saved turns into the thread once it's selected, so
  // chats survive refresh / tab navigation. New chats start empty (id null);
  // past sessions live in the sidebar and load on click.
  useEffect(() => {
    if (running || activeConversationId == null || !convTurns) return
    if (loadedConvRef.current === activeConversationId) return
    loadedConvRef.current = activeConversationId
    setTurns(turnsFromHistory(convTurns))
  }, [activeConversationId, convTurns, running, setTurns])

  // Start a fresh chat (no session until the first message creates one).
  const newChat = useCallback(() => {
    if (running) return
    setPending(null)
    setResumeToken(null)
    setError(null)
    loadedConvRef.current = null
    setTurns([])
    setInput("")
    setActiveConversationId(null)
  }, [running, setTurns, setInput, setActiveConversationId])

  // Open a past session (its turns load via the effect above).
  const selectConversation = useCallback(
    (id: number) => {
      if (running || id === activeConversationId) return
      setPending(null)
      setResumeToken(null)
      setError(null)
      loadedConvRef.current = null
      setTurns([])
      setActiveConversationId(id)
    },
    [running, activeConversationId, setTurns, setActiveConversationId],
  )

  /** Apply a terminal payload: either show the answer or surface a pause. */
  const settle = useCallback((result: Terminal) => {
    // The streamed text now becomes a real saved turn (below) — drop the live
    // preview so it doesn't double up with the persisted bubble.
    setStreamingText("")
    setCaughtDrafts([])
    // The advisor's calendar tools (add/remove_from_calendar) may have edited
    // the active calendar mid-run — refresh so the Schedule tab reflects it.
    queryClient.invalidateQueries({ queryKey: ["calendars"] })
    // A fresh prompt just spent quota — refresh the "N left this month" counter
    // in the composer and the profile-menu advisor line, both fed by the quota.
    queryClient.invalidateQueries({ queryKey: ["advisor-quota"] })
    // Adopt the session this turn was saved under: for a brand-new chat the
    // server just created it, so claim its id and refresh the sidebar list.
    const cid = result.conversationId
    if (cid != null) {
      loadedConvRef.current = cid
      setActiveConversationId((prev) => prev ?? cid)
      queryClient.invalidateQueries({ queryKey: ["advisor-conversations"] })
      queryClient.invalidateQueries({ queryKey: ["advisor-conversation-turns", cid] })
    }
    if (result.status === "paused") {
      const p = result.pending
      setPending(p)
      setResumeToken(result.resumeToken)
      if (p.kind === "ask_user") {
        const question = p.question
        setTurns((prev) => [...prev, {
          role: "assistant", content: question,
          courses: result.courses, schedule: result.schedule,
        }])
      }
    } else {
      setPending(null)
      setResumeToken(null)
      if (
        result.content.trim() ||
        (result.courses && result.courses.length > 0) ||
        (result.roadmap && result.roadmap.terms.length > 0)
        || (result.schedule && result.schedule.sections.length > 0)
      ) {
        setTurns((prev) => [
          ...prev,
          {
            role: "assistant",
            content: result.content,
            courses: result.courses,
            flags: result.flags,
            caughtDrafts: result.caughtDrafts,
            roadmap: result.roadmap,
            schedule: result.schedule,
            turnId: result.turnId ?? null,
          },
        ])
      }
    }
  }, [queryClient, setActiveConversationId, setTurns])

  const drive = useCallback(
    async (run: (ctx: { signal: AbortSignal; onStep: (s: AgentStep) => void }) => Promise<Terminal>) => {
      const controller = new AbortController()
      abortRef.current = controller
      stoppedRef.current = false
      setRunning(true)
      setError(null)
      setPlan([])
      setStreamingText("")
      setCaughtDrafts([])
      setReasoningText("")
      setReasoningSeconds(null)
      // Measured from the first reasoning delta, not from the run starting, so
      // the number describes thinking rather than connection setup.
      let reasoningStartedAt: number | null = null

      // Advisor turns legitimately run long (up to 8 LLM iterations), so don't
      // impose a fixed deadline — instead abort only if a stream goes silent
      // (no step/terminal) for IDLE_MS. Each step resets the watchdog.
      let idle = setTimeout(() => controller.abort(), IDLE_MS)
      // Prose the model has already streamed on EARLIER hops, plus the hop
      // currently streaming. They are kept apart because only a completed hop
      // is eligible to be folded in: `joinProse` de-duplicates a hop that
      // restates an earlier one, and a half-streamed hop has not said yet
      // whether it is going to.
      //
      // This used to REPLACE the visible text on every hop boundary, which
      // erased answer text the student was already reading and then restored
      // it when the final bubble landed. The server has always kept every hop
      // (`joinProse` in advisor-agent.service.ts); only the live view threw
      // them away, so the two disagreed for the length of the turn.
      let carriedProse = ""
      let hopProse = ""
      const onStep = (s: AgentStep) => {
        clearTimeout(idle)
        idle = setTimeout(() => controller.abort(), IDLE_MS)
        onStepExtraRef.current?.(s)
        if (s.kind === "token") {
          hopProse += s.content ?? ""
          setStreamingText(noDashes(joinProse(carriedProse, hopProse)))
          return
        }
        if (s.kind === "reasoning") {
          if (reasoningStartedAt == null) reasoningStartedAt = Date.now()
          setReasoningSeconds(Math.max(1, Math.round((Date.now() - reasoningStartedAt) / 1000)))
          // `restart` marks the first delta of a new hop: replace rather than
          // append, so six hops of thinking don't run together into one block.
          setReasoningText((prev) => (s.restart ? "" : prev) + (s.content ?? ""))
          // Reasoning is not a step in the plan and must not reset the "next
          // token starts a fresh hop" flag — returning here keeps both true.
          return
        }
        if (s.kind === "tool_result" && s.name === "update_plan") {
          // The board beside the chat updates as Atlas edits it, not at the end.
          queryClient.invalidateQueries({ queryKey: QUERY_KEYS.degreePlan })
          queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
        }
        if (s.kind === "tool_result" && s.name === "recheck_answer") {
          // The checker withdrew the draft: fold it away and start the
          // correction on a clean bubble instead of under the old text.
          const draft = (s.result as { draft?: unknown } | undefined)?.draft
          if (typeof draft === "string" && draft.trim()) setCaughtDrafts((prev) => [...prev, draft])
          carriedProse = ""
          hopProse = ""
          setStreamingText("")
        }
        if (s.kind === "tool_call" && s.name !== "recheck_answer") {
          // The completed hop is now known to be intermediate. Keep useful
          // findings, remove standalone progress narration, and begin the next
          // hop without erasing the substantive text the student already saw.
          carriedProse = joinProse(carriedProse, stripProgressNarration(hopProse))
          hopProse = ""
          setStreamingText(noDashes(carriedProse))
        }
        setPlan((prev) => {
          if (s.kind === "tool_call") {
            const label = stepLabel(s)
            // Collapse a run of identical consecutive steps (e.g. pulling six
            // courses in a row) into one row with a count, instead of stacking
            // six near-identical lines.
            const last = prev[prev.length - 1]
            if (last && last.label === label) {
              return prev.map((p, i) =>
                i === prev.length - 1 ? { ...p, status: "in-progress", count: (p.count ?? 1) + 1 } : p,
              )
            }
            return [...prev, { id: `${prev.length}-${s.name ?? "step"}`, label, status: "in-progress", count: 1 }]
          }
          if (s.kind === "tool_result") {
            // Check off the most recent still-running row.
            const last = prev.map((p) => p.status).lastIndexOf("in-progress")
            return last === -1 ? prev : prev.map((p, i) => (i === last ? { ...p, status: "completed" } : p))
          }
          return prev // "final": leave the list as the agent wraps up
        })
      }

      try {
        settle(await run({ signal: controller.signal, onStep }))
      } catch (e) {
        if (controller.signal.aborted) {
          // User-initiated Stop is silent; a watchdog abort is a timeout.
          if (!stoppedRef.current) setError("The advisor went quiet. Try again.")
        } else {
          setError(errorMessage(e, "The advisor could not finish that turn."))
        }
      } finally {
        clearTimeout(idle)
        abortRef.current = null
        setRunning(false)
      }
    },
    [settle, queryClient],
  )

  const stop = useCallback(() => {
    stoppedRef.current = true
    abortRef.current?.abort()
  }, [])

  const send = useCallback(
    (message: string, image?: string) => {
      const text = message.trim()
      if ((!text && !image) || running) return
      const history = turns
      setTurns((prev) => [...prev, { role: "user", content: image ? `${text} 📎 (image attached)`.trim() : text }])
      setInput("")
      void drive((ctx) =>
        streamAdvisor(
          {
            message: text,
            history,
            image,
            conversationId: activeConversationId,
            ...(surface === "plan" ? { surface } : {}),
          },
          ctx,
        ),
      )
    },
    [running, turns, drive, activeConversationId, setTurns, setInput, surface],
  )

  const answerAsk = useCallback(
    (value: string) => {
      const text = value.trim()
      if (!text || !pending || pending.kind !== "ask_user" || !resumeToken) return
      setTurns((prev) => [...prev, { role: "user", content: text }])
      setAnswer("")
      const token = resumeToken
      setPending(null)
      void drive((ctx) =>
        streamAdvisor(
          { resume: { resumeToken: token, answer: text }, conversationId: activeConversationId },
          ctx,
        ),
      )
    },
    [pending, resumeToken, drive, activeConversationId, setTurns],
  )

  const resolveConfirm = useCallback(
    (confirm: boolean) => {
      if (!pending || pending.kind !== "confirm" || !resumeToken) return
      const token = resumeToken
      setPending(null)
      void drive((ctx) =>
        streamAdvisor(
          { resume: { resumeToken: token, confirm }, conversationId: activeConversationId },
          ctx,
        ),
      )
    },
    [pending, resumeToken, drive, activeConversationId],
  )

  return {
    ...chat,
    running,
    plan,
    streamingText,
    caughtDrafts,
    reasoningText,
    reasoningSeconds,
    pending,
    answer,
    setAnswer,
    error,
    scrollRef,
    newChat,
    selectConversation,
    send,
    answerAsk,
    resolveConfirm,
    stop,
  }
}
