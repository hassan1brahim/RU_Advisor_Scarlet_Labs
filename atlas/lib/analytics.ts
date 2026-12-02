// Analytics are off in RU Advisor. The planner UI still calls these hooks, so they stay as no-ops;
// the failure classifiers are real because the advisor panel uses them to pick an error message.

type DurationBucket = "under_250ms" | "250ms_to_1s" | "1s_to_3s" | "3s_to_10s" | "over_10s"

export type ApiFailureKind =
  | "offline"
  | "cancelled"
  | "timeout"
  | "network"
  | "auth"
  | "validation"
  | "client"
  | "server"
  | "invalid_response"

// Callers pass extra diagnostic fields; with analytics off they are ignored.
type ApiFailure = { path: string; kind: ApiFailureKind } & Record<string, unknown>

interface ExceptionContext {
  source: "error_boundary" | "advisor_stream"
  boundary?: string
  stage?: "connection" | "http" | "stream_parse" | "stream_read" | "stream_ended"
  requestId?: string | null
  received_bytes?: boolean
  attempt_count?: number
}

export function durationBucket(durationMs: number): DurationBucket {
  if (durationMs < 250) return "under_250ms"
  if (durationMs < 1_000) return "250ms_to_1s"
  if (durationMs < 3_000) return "1s_to_3s"
  if (durationMs < 10_000) return "3s_to_10s"
  return "over_10s"
}

export const capture: (event: string, properties?: Record<string, unknown>) => void = () => {}

export const captureException: (error: unknown, context: ExceptionContext) => void = () => {}

export const captureApiFailure: (failure: ApiFailure) => void = () => {}

export const noteApiSuccess: (path: string, method?: string, apiOrigin?: string) => void = () => {}

export function httpFailureKind(status: number): ApiFailureKind {
  if (status === 401) return "auth"
  if (status === 400 || status === 409 || status === 422) return "validation"
  if (status >= 500) return "server"
  return "client"
}

export function transportFailureKind(error: unknown, fallback: ApiFailureKind): ApiFailureKind {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline"
  const name = error instanceof Error ? error.name : ""
  if (name === "AbortError") return "cancelled"
  if (name === "TimeoutError") return "timeout"
  // Browsers reject interrupted fetches and body reads with a TypeError (Safari says "Load failed").
  if (error instanceof TypeError) return "network"
  return fallback
}
