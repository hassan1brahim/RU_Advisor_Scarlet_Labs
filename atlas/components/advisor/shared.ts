// Shared types + SSE plumbing for the advisor chat tab. The backend streams the
// agent loop over SSE: `step` events (one per tool_call / tool_result / final)
// then a terminal `done` | `paused` | `error` event.
import { ADVISOR_STREAM_ORIGIN, advisorStreamUrl } from "@/atlas/lib/api-base"
import { capture, captureApiFailure, captureException, durationBucket, httpFailureKind, type ApiFailureKind } from "@/atlas/lib/analytics"
import type { GenerateSchedulesResponse } from "@/atlas/lib/types"

export type ChatTurn = { role: "user" | "assistant"; content: string }

export const ADVISOR_NAME = "RU Advisor"

export type AgentStep = {
  kind: "tool_call" | "tool_result" | "token" | "final" | "reasoning"
  name?: string
  args?: Record<string, unknown>
  result?: unknown
  content?: string
  failureKind?: "cap" | "tool_error"
  hop?: number
  toolCallCount?: number
  ms?: number
  cached?: boolean
  /** On a `reasoning` step: this delta starts a new hop's thinking, so replace
   * the panel's text rather than appending to it. */
  restart?: boolean
}

/**
 * The deterministic verifier's verdict on one final answer (#632).
 *
 * Reported to analytics so the "under 3% refusal rate" release gate is readable
 * without a database query. `skipped` means the answer had nothing checkable in
 * it and is NOT the same as verifying cleanly: a rate over all turns and a rate
 * over verified turns are different numbers. `verifier_unavailable` means the
 * verifier itself threw, which says nothing about the answer and must never be
 * counted as a refusal.
 *
 * Absent on a pause, which is not a final answer.
 */
export type VerificationRecord = {
  outcome:
    | "skipped"
    | "clean"
    | "corrected"
    | "annotated"
    | "degraded"
    | "blocked"
    | "verifier_unavailable"
  checks: string[]
}

type AdvisorTurnMetrics = {
  verification?: VerificationRecord
  modelCalls?: number
  hopCount?: number
  modelMs?: number
  toolMs?: number
  promptChars?: number
  usage?: {
    promptTokens?: number
    completionTokens?: number
    totalTokens?: number
    cacheHitTokens?: number
    cacheMissTokens?: number
  }
}

export type PendingAction =
  | { kind: "ask_user"; toolCallId: string; question: string; options?: string[] }
  | { kind: "confirm"; toolCallId: string; tool: string; args: Record<string, unknown> }

/** A course the advisor's answer is about, hydrated client-side into a card. */
export type RecommendedCourse = {
  subject: string
  number: string
  reason?: "satisfies_requirement" | "core" | "minor" | "free_elective" | "interest" | "schedule_fit"
  term?: { year: string; term: "spring" | "summer" | "fall" | "winter" }
}

export type AdvisorSchedule = {
  term: string
  year: string
  campus: string
  sections: {
    subject: string
    number: string
    index: number
    section: string | null
    title: string | null
    credits: string | null
  }[]
}

/** A multi-semester plan from build_roadmap, rendered as a term timeline below
 * the answer (the structured alternative to the model's markdown plan table). */
export type AdvisorRoadmap = {
  terms: {
    year: number
    term: string
    courses: { code: string; title: string | null; credits: number }[]
    term_credits: number
  }[]
  unplaceable: { code: string; reason: string }[]
  total_credits: number
  graduates: { year: number; term: string } | null
}

/**
 * A per-course finding the verifier attached to this answer (#575/#740).
 *
 * `annotate` is the severity that reaches a student with the answer intact:
 * the course card still renders, with the uncertainty stated beside it. A
 * `block` flag never arrives (the turn is refused instead) and a `retract`
 * flag's course has already been dropped from `courses`, so neither has a card
 * to attach to.
 *
 */
export type CourseFlag = {
  subject: string
  number: string
  kind: string
  severity: "block" | "retract" | "annotate"
  message: string
}

export type DonePayload = AdvisorTurnMetrics & {
  status: "done" | "degraded"
  content: string
  steps: AgentStep[]
  courses?: RecommendedCourse[]
  /** Per-course findings to show beside the cards. Empty on a clean answer. */
  flags?: CourseFlag[]
  /** Drafts the checker withdrew before this answer; shown behind one line. */
  caughtDrafts?: string[]
  // The term-by-term plan, when the agent ran build_roadmap (else null/absent).
  roadmap?: AdvisorRoadmap | null
  // A concrete same-term section plan from build_schedule, when available.
  schedule?: AdvisorSchedule | null
  scheduleOptions?: GenerateSchedulesResponse | null
  // Present only when the turn was logged (student opted in) — keys the 👍/👎 UI.
  turnId?: number | null
  // The chat session this turn was saved under (null when logging is off). The
  // client adopts it after a new chat's first message so the sidebar updates.
  conversationId?: number | null
}
export type PausedPayload = AdvisorTurnMetrics & {
  status: "paused"
  pending: PendingAction
  /** One-time token for the server-held continuation. The transcript itself no
   *  longer travels to the browser -- see server/src/advisor/resume-store.ts. */
  resumeToken: string
  steps: AgentStep[]
  courses?: RecommendedCourse[]
  schedule?: AdvisorSchedule | null
  scheduleOptions?: GenerateSchedulesResponse | null
  conversationId?: number | null
}
export type Terminal = DonePayload | PausedPayload

/** Friendly labels for the activity indicator, keyed by tool name. */
const STEP_LABELS: Record<string, string> = {
  get_student_profile: "Reading your record…",
  search_courses: "Searching the catalog…",
  when_offered: "Checking when it's offered…",
  find_degree: "Looking up your degree…",
  audit_graduation: "Checking graduation progress…",
  get_professor_ratings: "Looking up professor ratings…",
  research_instructors: "Researching who teaches it…",
  get_course: "Pulling course details…",
  build_schedule: "Building a conflict-free schedule…",
  generate_schedules: "Generating ranked schedule options…",
  build_roadmap: "Mapping your path to graduation…",
  save_plan: "Saving your plan…",
  update_plan: "Updating your Plan board…",
  mark_completed: "Updating your transcript…",
  update_memory: "Remembering that…",
  watch_section: "Setting a seat alert…",
  ask_user: "Thinking…",
}

/**
 * Join prose the model streamed across hops into the one answer it is becoming.
 *
 * ⚠️ MUST stay behaviourally identical to `joinProse` in
 * `server/src/advisor/advisor-agent.service.ts`, which is what actually builds
 * the saved answer. The live view used to REPLACE each hop's text instead of
 * joining it, so a turn that wrote an answer, looked one more thing up, then
 * carried on would visibly erase what the student had already read, and then
 * restore it when the final bubble landed. The two sides disagreeing is the
 * bug; `shared.parity.test.ts` pins them together.
 */
export function joinProse(carried: string, last: string): string {
  const a = carried.trim()
  const b = last.trim()
  if (!a) return b
  if (!b) return a
  // A model that repeats its earlier text verbatim in the closing hop should
  // not have it printed twice.
  if (b.includes(a)) return b
  if (a.includes(b)) return a
  return `${a}\n\n${b}`
}

const PROGRESS_NARRATION_RE =
  /^\s*(?:(?:first|next|now|also)[,:-]?\s*)?(?:let me|i(?:['’]ll| will|['’]m going to| am going to)|i need to)\s+(?:also\s+|now\s+)?(?:check|look|pull|fetch|find|search|figure out|build|review|verify|inspect|compare|audit|see|gather|confirm)\b/i

/**
 * Strips em-dashes from the streamed answer (#935), so the live text matches
 * the final bubble. Must stay in parity with server/src/advisor/answer-style.ts.
 */
export function noDashes(text: string): string {
  if (!/[\u2013\u2014]/.test(text)) return text
  return text
    .replace(/(\d)[ \t]*\u2013[ \t]*(\d)/g, "$1-$2")
    .replace(/[ \t]*(?:\u2014|[ \t]\u2013[ \t])[ \t]*/g, ", ")
    .replace(/\u2013/g, "-")
    .replace(/, ([,.;:!?)])/g, "$1")
    .replace(/(^|\n), /g, "$1")
    .replace(/, (\n|$)/g, "$1")
}

/** Must stay in parity with the server-side hop filter. */
export function stripProgressNarration(content: string): string {
  return content
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph && !PROGRESS_NARRATION_RE.test(paragraph))
    .join("\n\n")
}

export function stepLabel(step: AgentStep | undefined): string {
  if (!step) return "Thinking…"
  if (step.kind === "final") return "Wrapping up…"
  return (step.name && STEP_LABELS[step.name]) || "Working…"
}

/** A short human summary of a pending write, shown in the confirm card. */
export function describePendingWrite(p: Extract<PendingAction, { kind: "confirm" }>, opts: { draft?: boolean } = {}): string {
  if (p.tool === "edit_calendar") {
    const where = opts.draft ? "this draft" : "your active schedule"
    if (p.args.action === "add") return `Add ${p.args.subject ?? "?"}:${p.args.number ?? "?"} (section ${p.args.index ?? "?"}) to ${where}?`
    if (p.args.action === "remove") return `Remove section ${p.args.index ?? "?"} from ${where}?`
    if (p.args.action === "replace") {
      const n = Array.isArray(p.args.sections) ? p.args.sections.length : 0
      return n ? `Replace your active schedule with these ${n} sections?` : "Clear your active schedule?"
    }
  }
  if (p.tool === "save_plan") {
    const name = typeof p.args.name === "string" && p.args.name ? ` "${p.args.name}"` : ""
    return `Save this schedule${name} to your plans?`
  }
  if (p.tool === "mark_completed") {
    const code = `${p.args.subject ?? "?"}:${p.args.number ?? "?"}`
    const grade = typeof p.args.grade === "string" ? ` (${p.args.grade})` : ""
    return `Mark ${code}${grade} as completed on your transcript?`
  }
  if (p.tool === "add_to_calendar") {
    return `Add ${p.args.subject ?? "?"}:${p.args.number ?? "?"} (section ${p.args.index ?? "?"}) to your active schedule?`
  }
  if (p.tool === "watch_section") {
    const course = typeof p.args.course === "string" && p.args.course ? `${p.args.course} ` : ""
    return `Watch ${course}section ${p.args.index ?? "?"} and email you when a seat opens?`
  }
  if (p.tool === "remove_from_calendar") {
    return `Remove section ${p.args.index ?? "?"} from your active schedule?`
  }
  if (p.tool === "add_to_draft") {
    return `Add ${p.args.subject ?? "?"}:${p.args.number ?? "?"} (section ${p.args.index ?? "?"}) to this draft?`
  }
  if (p.tool === "remove_from_draft") {
    return `Remove section ${p.args.index ?? "?"} from this draft?`
  }
  return `Allow the advisor to run ${p.tool}?`
}

/** Where the chat is open. `plan` lets Atlas edit the Plan board. */
export type ChatSurface = "advisor" | "plan"

export type StreamBody =
  | { message: string; history: ChatTurn[]; image?: string; conversationId?: number | null; draftId?: number; surface?: ChatSurface }
  | { resume: { resumeToken: string; confirm: boolean }; conversationId?: number | null; draftId?: number }
  | { resume: { resumeToken: string; answer: string }; conversationId?: number | null; draftId?: number }

type StreamStage = "connection" | "http" | "stream_parse" | "stream_read" | "stream_ended"
type AdvisorFailureStage = "connection" | "http" | "stream_parse" | "model"

class StreamAttemptFailure extends Error {
  constructor(
    readonly original: unknown,
    readonly stage: StreamStage,
    readonly advisorFailureStage: AdvisorFailureStage,
    readonly requestId: string | null,
    readonly responseStatus: number,
    readonly receivedBytes: boolean,
  ) {
    super(original instanceof Error ? original.message : "Advisor stream failed")
    this.name = original instanceof Error ? original.name : "Error"
  }
}

function newAdvisorTurnId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}

function errorName(error: unknown): string | undefined {
  return error instanceof Error && error.name ? error.name : undefined
}

function errorHint(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined
}

async function streamAdvisorAttempt(
  body: StreamBody,
  opts: { onStep: (s: AgentStep) => void; signal?: AbortSignal },
  turnProperties: Record<string, unknown>,
  exhaustedTools: Set<string>,
): Promise<Terminal> {
  const path = "/advisor/chat/stream"
  let stage: StreamStage = "connection"
  let requestId: string | null = null
  let responseStatus = 0
  let advisorFailureStage: AdvisorFailureStage = "connection"
  let receivedBytes = false

  try {
    const res = await fetch(advisorStreamUrl(path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      signal: opts.signal,
      body: JSON.stringify(body),
    })
    stage = "http"
    advisorFailureStage = "http"
    responseStatus = res.status
    requestId = res.headers.get("X-Request-Id")
    if (res.status === 401) throw new Error("Sign in to use the advisor")
    if (res.status === 429) {
      const responseBody = (await res.json().catch(() => null)) as { message?: string } | null
      throw new Error(responseBody?.message ?? "You're sending messages too fast. Try again soon.")
    }
    if (!res.ok || !res.body) throw new Error("The advisor is unavailable right now")

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ""

    while (true) {
      stage = "stream_read"
      advisorFailureStage = "connection"
      const { done, value } = await reader.read()
      if (done) break
      if (value.byteLength > 0) receivedBytes = true
      buffer += decoder.decode(value, { stream: true })
      const frames = buffer.split("\n\n")
      buffer = frames.pop() ?? ""

      for (const frame of frames) {
        let event = ""
        let dataStr = ""
        for (const line of frame.trim().split("\n")) {
          if (line.startsWith("event: ")) event = line.slice(7).trim()
          if (line.startsWith("data: ")) dataStr = line.slice(6).trim()
        }
        if (!dataStr) continue
        stage = "stream_parse"
        advisorFailureStage = "stream_parse"
        const data = JSON.parse(dataStr)
        if (event === "step") {
          const step = data as AgentStep
          if (step.kind === "tool_result" && typeof step.ms === "number") {
            capture("advisor_tool_result", {
              ...turnProperties,
              tool_name: step.name ?? "unknown",
              tool_ms: step.ms,
              duration_bucket: durationBucket(step.ms),
              cached: step.cached ?? false,
              hop: step.hop,
              tool_call_count: step.toolCallCount,
              outcome: step.failureKind ?? "success",
            })
          }
          if (step.kind === "tool_result" && step.failureKind === "tool_error") {
            capture("advisor_tool_failed", {
              ...turnProperties,
              tool_name: step.name ?? "unknown",
              failure_kind: "tool_error",
              hop: step.hop,
              tool_call_count: step.toolCallCount,
            })
          } else if (
            step.kind === "tool_result" &&
            step.failureKind === "cap" &&
            !exhaustedTools.has(step.name ?? "unknown")
          ) {
            const name = step.name ?? "unknown"
            exhaustedTools.add(name)
            capture("tool_budget_exhausted", {
              ...turnProperties,
              tool_name: name,
              hop: step.hop,
              tool_call_count: step.toolCallCount,
            })
          }
          opts.onStep(step)
        } else if (event === "done" || event === "paused" || event === "degraded") {
          return data as Terminal
        } else if (event === "error") {
          advisorFailureStage = "model"
          throw new Error((data as { message?: string }).message ?? "Advisor error")
        }
      }
    }
    stage = "stream_ended"
    throw new Error("The advisor stream ended unexpectedly")
  } catch (error) {
    throw new StreamAttemptFailure(
      error,
      stage,
      advisorFailureStage,
      requestId,
      responseStatus,
      receivedBytes,
    )
  }
}

/**
 * POST to the streaming advisor endpoint and drive the SSE response. Calls
 * `onStep` for each step event; resolves with the terminal payload (done or
 * paused). Throws on transport/auth errors or a server `error` event.
 */
export async function streamAdvisor(
  body: StreamBody,
  opts: { onStep: (s: AgentStep) => void; signal?: AbortSignal },
): Promise<Terminal> {
  const path = "/advisor/chat/stream"
  const startedAt = Date.now()
  const turnId = newAdvisorTurnId()
  const turnProperties = {
    turn_id: turnId,
    conversation_kind: body.conversationId == null ? "new" : "continuation",
    draft_scoped: body.draftId != null,
    surface: ("surface" in body && body.surface) || "advisor",
  }
  capture("advisor_turn_started", turnProperties)
  const exhaustedTools = new Set<string>()
  let firstTokenMs: number | null = null
  const measuredOpts = {
    ...opts,
    onStep: (step: AgentStep) => {
      if (firstTokenMs == null && step.kind === "token" && step.content) {
        firstTokenMs = Date.now() - startedAt
      }
      opts.onStep(step)
    },
  }

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const terminal = await streamAdvisorAttempt(body, measuredOpts, turnProperties, exhaustedTools)
      const terminalEvent = terminal.status === "done"
        ? "advisor_turn_completed"
        : terminal.status === "degraded"
          ? "advisor_turn_failed"
          : "advisor_turn_paused"
      capture(terminalEvent, {
        ...turnProperties,
        duration_bucket: durationBucket(Date.now() - startedAt),
        model_ms: terminal.modelMs,
        tool_ms: terminal.toolMs,
        model_calls: terminal.modelCalls,
        hop_count: terminal.hopCount ?? terminal.modelCalls,
        prompt_chars: terminal.promptChars,
        prompt_tokens: terminal.usage?.promptTokens,
        completion_tokens: terminal.usage?.completionTokens,
        first_token_ms: firstTokenMs,
        first_token_bucket: firstTokenMs == null ? "none" : durationBucket(firstTokenMs),
        streamed_token_seen: firstTokenMs != null,
        // Reported on every terminal turn, including `skipped`, so the refusal
        // rate can be taken over the denominator the gate was set against
        // rather than over all turns. "none" is a paused turn or one that
        // predates this, never an answer that verified cleanly.
        verifier_outcome: terminal.verification?.outcome ?? "none",
        verifier_checks: terminal.verification?.checks ?? [],
        verifier_ran:
          terminal.verification != null &&
          terminal.verification.outcome !== "skipped",
        attempt_count: attempt,
        ...(terminal.status === "degraded" ? { reason: "model_provider_failure" } : {}),
        ...(terminal.status === "paused" ? { pause_kind: terminal.pending.kind } : {}),
      })
      return terminal
    } catch (caught) {
      const failure = caught as StreamAttemptFailure
      const error = failure.original
      const name = errorName(error) ?? ""
      const expectedHttp = failure.responseStatus === 401 || failure.responseStatus === 429
      const retryable =
        attempt === 1 &&
        name !== "AbortError" &&
        !expectedHttp &&
        !failure.receivedBytes &&
        failure.advisorFailureStage === "connection"

      if (retryable) {
        capture("advisor_stream_retry", {
          ...turnProperties,
          failure_stage: failure.stage,
          error_name: errorName(error),
          received_bytes: false,
          attempt_count: attempt,
        })
        continue
      }

    const cancelled = name === "AbortError"
    if (cancelled) {
        capture("advisor_turn_cancelled", {
          ...turnProperties,
          duration_bucket: durationBucket(Date.now() - startedAt),
          attempt_count: attempt,
        })
    } else {
      capture("advisor_turn_failed", {
        ...turnProperties,
        duration_bucket: durationBucket(Date.now() - startedAt),
          failure_stage: failure.advisorFailureStage,
        expected: expectedHttp,
        // 401 and 429 are both "expected" but opposite situations (#706 F-9).
        status: failure.responseStatus || undefined,
          received_bytes: failure.receivedBytes,
          attempt_count: attempt,
      })
    }
    if (!cancelled && !expectedHttp) {
        // No status, or a stream that died mid-body on a 200, is transport.
        // Anything else is an HTTP outcome and is named by the one shared
        // classifier, so a 400 here means what a 400 means everywhere else.
        const kind: ApiFailureKind = failure.responseStatus === 0 || failure.responseStatus === 200
          ? "network"
          : httpFailureKind(failure.responseStatus)
        captureApiFailure({
          path,
          method: "POST",
          status: failure.responseStatus || undefined,
          durationMs: Date.now() - startedAt,
          requestId: failure.requestId,
          kind,
          errorName: errorName(error),
          errorHint: errorHint(error),
          receivedBytes: failure.receivedBytes,
          attemptCount: attempt,
          apiOrigin: ADVISOR_STREAM_ORIGIN,
        })
        captureException(new Error(`Advisor ${failure.stage} failure`), {
          source: "advisor_stream",
          stage: failure.stage,
          requestId: failure.requestId,
          received_bytes: failure.receivedBytes,
          attempt_count: attempt,
        })
    }
    throw error
    }
  }

  throw new Error("The advisor is unavailable right now")
}
