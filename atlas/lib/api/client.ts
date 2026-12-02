// The HTTP client every api module shares: fetch plumbing, retry, error
// shaping, failure telemetry and the cached session.
//
// Split out of the 2,796-line lib/api.ts (#645).

import type { User } from "../types"
import { SAMPLE_READ_ONLY, announceSampleBlocked, withSampleHeader } from "@/atlas/lib/sample"
import { OFFLINE_ERROR_MESSAGE, UNREACHABLE_ERROR_MESSAGE } from "@/atlas/lib/app-runtime"
import { clearPersistedQueryCache } from "@/atlas/lib/query-persist"
import { captureApiFailure, captureBeforeUnload, httpFailureKind, noteApiSuccess, transportFailureKind, type ApiFailureKind } from "@/atlas/lib/analytics"
import { parseNullableBody } from "@/atlas/lib/nullable-body"

// JSON APIs stay same-origin through Next's rewrite. Only Advisor SSE bypasses
// that rewrite, because streaming responses are buffered there.
export const API_BASE = "/api/engine"
const SESSION_CACHE_KEY = "atlasru.session.v1"
export const REFERENCE_DATA_STALE_TIME = 12 * 60 * 60 * 1000

export function readCachedSession(): User | null | undefined {
  if (typeof window === "undefined") return undefined
  try {
    const raw = window.localStorage.getItem(SESSION_CACHE_KEY)
    return raw == null ? undefined : JSON.parse(raw) as User | null
  } catch {
    return undefined
  }
}

export function writeCachedSession(user: User | null) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(user))
  } catch { /* ignore storage failures */ }
}

export function clearCachedSession() {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(SESSION_CACHE_KEY)
  } catch { /* ignore storage failures */ }
}

/** Invalidate everything that depends on calendar state (list + active). */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    /** HTTP attempts already spent before this error reached React Query. */
    public readonly attempts = 1,
  ) {
    super(message)
    this.name = "ApiError"
  }
}

async function extractErrorMessage(res: Response, path: string): Promise<string> {
  try {
    const body = await res.json()
    if (typeof body?.detail === "string") return body.detail
    if (typeof body?.message === "string") return body.message
    if (Array.isArray(body?.message)) return body.message.join(", ")
  } catch { /* response wasn't JSON */ }
  return `Request failed (${res.status}): ${path}`
}

// A 401 on any private route means the session is no longer valid server-side
// (expired, or the account was deleted — the backend now revokes deleted users
// instead of letting a stale JWT keep passing). Drop the cached session so we
// don't rehydrate a ghost "signed-in" state on the next load; auth-gated queries
// don't fire while signed out, so this is safe for genuinely-anonymous requests.
async function isSampleReadOnly(res: Response): Promise<boolean> {
  try {
    const body = await res.clone().json()
    return body?.code === SAMPLE_READ_ONLY
  } catch {
    return false
  }
}

function handleUnauthorized(status: number): void {
  if (status === 401) clearCachedSession()
}

/** The ApiError for a fetch that never reached the server, or null if the
 * failure wasn't a network failure at all (rethrow those untouched). */
function networkError(error: unknown, attempts: number): ApiError | null {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return new ApiError(OFFLINE_ERROR_MESSAGE, 0, attempts)
  }
  if (error instanceof TypeError) return new ApiError(UNREACHABLE_ERROR_MESSAGE, 0, attempts)
  return null
}

/**
 * React Query retry policy for requests made through this client.
 *
 * Startup reads already retry short 5xx/network blips inside fetchApi. For a
 * persistent 5xx, retrying the whole query would multiply the same sequence
 * (three HTTP attempts becoming as many as nine). Ordinary one-attempt
 * requests retain the existing two Query-level retries.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.status < 500) return false
    if (error.attempts > 1) return false
  }
  return failureCount < 2
}

const STARTUP_RETRY_DELAYS_MS = [150, 450]
const RETRYABLE_STARTUP_ROUTES = new Set(["/auth/me", "/terms", "/billing/config"])

function isRetryableStartupGet(path: string, init?: RequestInit): boolean {
  const method = (init?.method ?? "GET").toUpperCase()
  return method === "GET" && RETRYABLE_STARTUP_ROUTES.has(path.split("?", 1)[0])
}

function waitForRetry(delayMs: number, signal?: AbortSignal | null): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason ?? new DOMException("Aborted", "AbortError"))
  return new Promise((resolve, reject) => {
    const timer = globalThis.setTimeout(resolve, delayMs + Math.floor(Math.random() * 75))
    signal?.addEventListener("abort", () => {
      globalThis.clearTimeout(timer)
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"))
    }, { once: true })
  })
}

async function fetchApi(path: string, init?: RequestInit): Promise<{ res: Response; startedAt: number }> {
  const startedAt = Date.now()
  const retryable = isRetryableStartupGet(path, init)
  const maxAttempts = retryable ? STARTUP_RETRY_DELAYS_MS.length + 1 : 1

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let res: Response
    try {
      res = await fetch(`${API_BASE}${path}`, { credentials: "include", ...init, headers: withSampleHeader(init?.headers) })
    } catch (error) {
      const name = error instanceof Error ? error.name : ""
      const kind = transportFailureKind(error, "network")
      if (kind === "network" && attempt < maxAttempts - 1) {
        await waitForRetry(STARTUP_RETRY_DELAYS_MS[attempt], init?.signal)
        continue
      }
      captureApiFailure({
        path,
        method: init?.method,
        durationMs: Date.now() - startedAt,
        kind,
        apiOrigin: "same-origin",
        errorName: name || undefined,
        errorHint: error instanceof Error ? error.message : undefined,
        attemptCount: attempt + 1,
      })
      const failure = networkError(error, attempt + 1)
      if (failure) throw failure
      throw error
    }

    if (!res.ok && res.status >= 500 && attempt < maxAttempts - 1) {
      await waitForRetry(STARTUP_RETRY_DELAYS_MS[attempt], init?.signal)
      continue
    }
    if (!res.ok && res.status === 403 && (await isSampleReadOnly(res))) {
      // A signed-out visitor tried to save on the shared sample: not a failure.
      announceSampleBlocked()
      throw new ApiError("Sign in to make this your own.", res.status, attempt + 1)
    }
    if (!res.ok) {
      captureApiFailure({
        path,
        method: init?.method,
        status: res.status,
        durationMs: Date.now() - startedAt,
        requestId: res.headers.get("X-Request-Id"),
        kind: httpFailureKind(res.status),
        apiOrigin: "same-origin",
        attemptCount: attempt + 1,
      })
      handleUnauthorized(res.status)
      throw new ApiError(await extractErrorMessage(res, path), res.status, attempt + 1)
    }
    noteApiSuccess(path, init?.method, "same-origin")
    return { res, startedAt }
  }

  throw new ApiError(UNREACHABLE_ERROR_MESSAGE, 0, maxAttempts)
}

/**
 * Report a body that could not be read.
 *
 * The status line and the body arrive in two phases, and only the first was
 * being classified. `fetchApi` maps an AbortError to "cancelled" and an offline
 * device to "offline" while awaiting the RESPONSE; reading the BODY can fail
 * for exactly those reasons too, but every such failure was landing here as
 * `invalid_response` — i.e. "the server sent something malformed".
 *
 * That is wrong for the common case. React Query aborts superseded requests, so
 * every typed-ahead catalog search that the user out-types cancels mid-body and
 * was reported as a server defect on a 200. Classify the cause before blaming
 * the response.
 */
function captureInvalidResponse(
  path: string,
  init: RequestInit | undefined,
  res: Response,
  startedAt: number,
  error: unknown,
): void {
  const name = error instanceof Error ? error.name : ""
  const kind = transportFailureKind(error, "invalid_response")
  captureApiFailure({
    path,
    method: init?.method,
    status: res.status,
    durationMs: Date.now() - startedAt,
    requestId: res.headers.get("X-Request-Id"),
    kind,
    errorName: name || undefined,
    errorHint: error instanceof Error ? error.message : undefined,
    apiOrigin: "same-origin",
  })
}

export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const { res, startedAt } = await fetchApi(path, init)
  try {
    return await res.json() as T
  } catch (error) {
    captureInvalidResponse(path, init, res, startedAt, error)
    throw error
  }
}

// For endpoints that can legitimately answer "nothing". See parseNullableBody
// for why an empty 200 and an explicit `null` are the same successful state.
export async function requestNullableJson<T>(path: string, init?: RequestInit): Promise<T | null> {
  const { res, startedAt } = await fetchApi(path, init)
  try {
    // res.text() is INSIDE the try: it rejects on an aborted or interrupted
    // body just as res.json() does, and outside it that failure escaped
    // unreported instead of being classified.
    return parseNullableBody<T>(await res.text())
  } catch (error) {
    captureInvalidResponse(path, init, res, startedAt, error)
    throw error
  }
}

export async function requestVoid(path: string, init?: RequestInit): Promise<void> {
  await fetchApi(path, init)
}
