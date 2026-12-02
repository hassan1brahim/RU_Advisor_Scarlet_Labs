import posthog from "@/atlas/lib/posthog-stub"
import { API_ORIGIN } from "@/atlas/lib/api-base"
import { APP_RELEASE, QUERY_CACHE_BUSTER } from "@/atlas/lib/app-runtime"

export type DurationBucket = "under_250ms" | "250ms_to_1s" | "1s_to_3s" | "3s_to_10s" | "over_10s"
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

export interface ApiFailure {
  path: string
  method?: string
  status?: number
  durationMs: number
  requestId?: string | null
  kind: ApiFailureKind
  /**
   * The browser's own error name for a fetch that never reached the server,
   * e.g. "TypeError". Every transport failure collapses into kind "network",
   * but a TypeError can mean DNS, TLS, CORS, a lifecycle interruption, content
   * blocking, or a deploy in flight. Without this the sub-cause is
   * unrecoverable, which is why 405 failures across 195 users could not be
   * diagnosed. See #559.
   */
  errorName?: string
  /** First line of the error message, truncated. Never a URL or user data. */
  errorHint?: string
  /** Whether a streaming response produced body bytes before transport failed. */
  receivedBytes?: boolean
  /** Number of transport attempts made for one logical request. */
  attemptCount?: number
  /** Origin actually used by this request; never includes a path. */
  apiOrigin?: string
}

/**
 * Which boundary caught the error. `global` means the root layout itself threw
 * and the whole document was replaced, which is the worst case and should stay
 * rare; `tab` means the app shell survived. Without this, every boundary
 * reported identically and there was no way to tell a contained failure from a
 * full-page crash.
 */
export type ExceptionBoundary = "global" | "app" | "tab"

export interface ExceptionContext {
  source: "error_boundary" | "advisor_stream"
  boundary?: ExceptionBoundary
  stage?: "connection" | "http" | "stream_parse" | "stream_read" | "stream_ended"
  requestId?: string | null
  received_bytes?: boolean
  attempt_count?: number
}

export interface PageLoadTelemetryInput {
  initialVisibilityState: DocumentVisibilityState | "unknown"
  currentVisibilityState: DocumentVisibilityState | "unknown"
  wasHidden: boolean
  navigation?: Partial<PerformanceNavigationTiming> | null
  firstContentfulPaintMs?: number | null
}

type AnalyticsEvent = {
  event: string
  properties?: Record<string, unknown>
}

const initialLoadVisibilityState: DocumentVisibilityState | "unknown" =
  typeof document === "undefined" ? "unknown" : document.visibilityState
let pageWasHidden = initialLoadVisibilityState === "hidden"
let pageLoadTelemetryInstalled = false

const failureWindows = new Map<string, { startedAt: number; count: number }>()
const FAILURE_WINDOW_MS = 60_000
const MAX_FAILURES_PER_WINDOW = 3
/**
 * `METHOD:route` -> when it last failed, for the recovery signal. Only routes
 * that have actually failed are held, and each entry is dropped the moment it
 * recovers, so this stays near-empty in a healthy session rather than growing
 * with every request the app makes.
 */
const recentFailures = new Map<string, number>()
const originIncidents = new Map<string, {
  startedAt: number
  routes: Set<string>
  /** Whether this incident has already emitted its one origin-level event. */
  reported: boolean
}>()

export function durationBucket(durationMs: number): DurationBucket {
  if (durationMs < 250) return "under_250ms"
  if (durationMs < 1_000) return "250ms_to_1s"
  if (durationMs < 3_000) return "1s_to_3s"
  if (durationMs < 10_000) return "3s_to_10s"
  return "over_10s"
}

/** Removes query values and replaces identifiers before a route leaves the browser. */
export function normalizeApiRoute(path: string): string {
  let pathname = path.split(/[?#]/, 1)[0] || "/"
  try {
    if (/^https?:\/\//i.test(path)) pathname = new URL(path).pathname
  } catch { /* fall back to the already query-stripped path */ }

  pathname = pathname.replace(/^\/api(?=\/|$)/, "") || "/"
  return pathname
    .split("/")
    .map((segment) => {
      if (!segment) return segment
      if (/^\d+$/.test(segment)) return ":id"
      if (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(segment)) return ":id"
      return segment
    })
    .join("/")
}

export function capture(event: string, properties?: Record<string, unknown>) {
  posthog.capture(event, properties)
}

function roundedDuration(end: number | undefined, start = 0): number | undefined {
  if (typeof end !== "number" || !Number.isFinite(end) || end <= 0) return undefined
  return Math.max(0, Math.round(end - start))
}

/**
 * Safe, low-cardinality facts that explain where a navigation spent its time.
 * No resource URLs, server-timing descriptions, or other user-controlled text
 * leave the browser.
 */
export function buildPageLoadProperties({
  initialVisibilityState,
  currentVisibilityState,
  wasHidden,
  navigation,
  firstContentfulPaintMs,
}: PageLoadTelemetryInput): Record<string, unknown> {
  const foreground = initialVisibilityState === "visible"
    && currentVisibilityState === "visible"
    && !wasHidden
  const transferSize = navigation?.transferSize
  const decodedBodySize = navigation?.decodedBodySize
  const cacheStatus = typeof transferSize !== "number"
    ? "unknown"
    : transferSize > 0
      ? "network"
      : (decodedBodySize ?? 0) > 0
        ? "browser_cache"
        : "unknown"

  return {
    load_started_visibility_state: initialVisibilityState,
    load_visibility_state: currentVisibilityState,
    load_was_hidden: wasHidden,
    load_is_foreground: foreground,
    fcp_available: typeof firstContentfulPaintMs === "number",
    fcp_ms: typeof firstContentfulPaintMs === "number" ? Math.round(firstContentfulPaintMs) : undefined,
    release: APP_RELEASE,
    query_cache_buster: QUERY_CACHE_BUSTER,
    ...(navigation ? {
      navigation_type: navigation.type,
      redirect_ms: roundedDuration(navigation.redirectEnd, navigation.redirectStart),
      dns_ms: roundedDuration(navigation.domainLookupEnd, navigation.domainLookupStart),
      connect_ms: roundedDuration(navigation.connectEnd, navigation.connectStart),
      tls_ms: navigation.secureConnectionStart && navigation.secureConnectionStart > 0
        ? roundedDuration(navigation.connectEnd, navigation.secureConnectionStart)
        : undefined,
      request_wait_ms: roundedDuration(navigation.responseStart, navigation.requestStart),
      ttfb_ms: roundedDuration(navigation.responseStart, navigation.startTime),
      response_download_ms: roundedDuration(navigation.responseEnd, navigation.responseStart),
      dom_interactive_ms: roundedDuration(navigation.domInteractive, navigation.startTime),
      dom_content_loaded_ms: roundedDuration(navigation.domContentLoadedEventEnd, navigation.startTime),
      load_event_ms: roundedDuration(navigation.loadEventEnd, navigation.startTime),
      navigation_duration_ms: roundedDuration(navigation.duration),
      transfer_size_bytes: transferSize,
      encoded_body_size_bytes: navigation.encodedBodySize,
      decoded_body_size_bytes: decodedBodySize,
      next_hop_protocol: navigation.nextHopProtocol || undefined,
      document_cache_status: cacheStatus,
    } : {}),
  }
}

function currentPageLoadProperties(): Record<string, unknown> {
  const navigation = typeof performance === "undefined"
    ? null
    : performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined
  const firstContentfulPaint = typeof performance === "undefined"
    ? null
    : performance.getEntriesByName("first-contentful-paint")[0]
  return buildPageLoadProperties({
    initialVisibilityState: initialLoadVisibilityState,
    currentVisibilityState: typeof document === "undefined" ? "unknown" : document.visibilityState,
    wasHidden: pageWasHidden,
    navigation,
    firstContentfulPaintMs: firstContentfulPaint?.startTime,
  })
}

/**
 * Add filterable lifecycle and navigation context to PostHog's web-vitals row.
 *
 * `before_send` runs on EVERY event, and `$web_vitals` is about 6% of them, so
 * the properties are gathered only after the guard. They used to be a default
 * parameter, which JS evaluates at call time — meaning two
 * `performance.getEntries*` scans and a ~25-key object were built for every
 * autocaptured click and then discarded a line later, on the main thread, in a
 * change whose whole purpose is measuring main-thread responsiveness.
 *
 * `loadProperties` stays injectable so tests can supply a fixed snapshot.
 */
export function enrichWebVitalsEvent<T extends AnalyticsEvent | null>(
  event: T,
  loadProperties?: Record<string, unknown>,
): T {
  if (!event || event.event !== "$web_vitals") return event
  return {
    ...event,
    properties: { ...event.properties, ...(loadProperties ?? currentPageLoadProperties()) },
  } as T
}

/**
 * Emit one navigation breakdown even when the browser never reports FCP/LCP.
 * The visibility listener deliberately stays active: LCP may finalize after
 * load, and a tab hidden in that interval must not count as foreground data.
 */
export function installPageLoadTelemetry(): void {
  if (pageLoadTelemetryInstalled || typeof window === "undefined" || typeof document === "undefined") return
  pageLoadTelemetryInstalled = true

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") pageWasHidden = true
  })

  const report = () => window.setTimeout(() => {
    capture("page_load_diagnostic", currentPageLoadProperties())
  }, 0)

  if (document.readyState === "complete") report()
  else window.addEventListener("load", report, { once: true })
}

/**
 * Capture an event that must survive the navigation happening right after it.
 *
 * The normal `capture` queues an XHR the browser is free to abandon when the
 * page unloads, which silently loses exactly the events fired at the end of a
 * flow — sign-out, account deletion. `sendBeacon` is the browser API built for
 * this: the request is handed to the user agent and delivered independently of
 * the page's lifetime.
 */
export function captureBeforeUnload(event: string, properties?: Record<string, unknown>) {
  posthog.capture(event, properties, { transport: "sendBeacon" })
}

export function captureException(error: unknown, context: ExceptionContext) {
  posthog.captureException(error, context)
}

function withinFailureRateLimit(key: string, now = Date.now()): boolean {
  const window = failureWindows.get(key)
  if (!window || now - window.startedAt >= FAILURE_WINDOW_MS) {
    failureWindows.set(key, { startedAt: now, count: 1 })
    return true
  }
  if (window.count >= MAX_FAILURES_PER_WINDOW) return false
  window.count += 1
  return true
}

export function captureApiFailure(failure: ApiFailure): void {
  // Offline navigation and deliberate aborts are expected browser state, not
  // production defects. In particular, never emit one event per cached query
  // when a device wakes up offline.
  if (failure.kind === "offline" || failure.kind === "cancelled") return

  const route = normalizeApiRoute(failure.path)
  const method = (failure.method ?? "GET").toUpperCase()
  const status = failure.status ?? 0
  const apiOrigin = failure.apiOrigin ?? (API_ORIGIN || "same-origin")

  // Recorded before any suppression, so a route that fails repeatedly still
  // reports the recovery even once its failure events are being held back.
  recentFailures.set(`${method}:${route}`, Date.now())

  // Several routes failing at once, browser-online, before any response is ONE
  // transport incident. Deduplicate it at the origin so a cold start does not
  // report three defects where there was one.
  //
  // Deliberately NOT gated on the origin being cross-origin: ordinary requests
  // now go through the same-origin rewrite, so that gate would leave this
  // reachable only by the advisor stream, and the `/terms` + `/auth/me` +
  // `/billing/config` cluster it exists for could never trigger it. Its silence
  // would then read as a fix rather than as a dead code path.
  //
  // The FIRST route still emits its own `api_request_failed`, because a single
  // blip on one route is not an origin outage and #568's per-route failure and
  // recovery pair has to keep working. Only the redundant copies from OTHER
  // routes in the same window are replaced, by one `api_origin_unreachable`.
  if (
    failure.kind === "network" &&
    status === 0 &&
    (typeof navigator === "undefined" || navigator.onLine !== false)
  ) {
    const now = Date.now()
    const existing = originIncidents.get(apiOrigin)
    if (!existing || now - existing.startedAt >= FAILURE_WINDOW_MS) {
      originIncidents.set(apiOrigin, { startedAt: now, routes: new Set([route]), reported: false })
    } else if (!existing.routes.has(route)) {
      existing.routes.add(route)
      if (!existing.reported) {
        existing.reported = true
        capture("api_origin_unreachable", {
          api_origin: apiOrigin,
          trigger_route: route,
          method,
          error_name: failure.errorName || undefined,
          error_hint: sanitizeErrorHint(failure.errorHint),
          ...transportContext(apiOrigin),
        })
      }
      return
    } else if (existing.reported) {
      // A repeat of a route already folded into a reported incident.
      return
    }
  }

  const key = `${method}:${route}:${status}:${failure.kind}`
  if (!withinFailureRateLimit(key)) return

  capture("api_request_failed", {
    route,
    method,
    status,
    duration_bucket: durationBucket(failure.durationMs),
    failure_kind: failure.kind,
    expected: failure.kind === "auth" || failure.kind === "validation" || failure.kind === "client",
    request_id: failure.requestId || undefined,
    ...transportContext(apiOrigin),
    error_name: failure.errorName || undefined,
    error_hint: sanitizeErrorHint(failure.errorHint),
    ...(failure.receivedBytes === undefined ? {} : { received_bytes: failure.receivedBytes }),
    ...(failure.attemptCount === undefined ? {} : { attempt_count: failure.attemptCount }),
  })
}

/**
 * The browser's own words for a failure, made safe to send.
 *
 * Sanitized HERE rather than at the call site because this function is the
 * egress boundary: every property that leaves the browser passes through it, so
 * a future caller cannot leak by forgetting to clean its input. Engines word
 * these differently ("Failed to fetch" / "Load failed" / "NetworkError when
 * attempting to fetch resource"), which is most of their diagnostic value.
 */
function sanitizeErrorHint(hint: string | undefined): string | undefined {
  if (!hint) return undefined
  const cleaned = hint
    .split("\n", 1)[0]
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "<url>")
    .trim()
  return cleaned ? cleaned.slice(0, 120) : undefined
}

/**
 * The browser state that separates one transport failure from another.
 *
 * A sub-250ms `TypeError` on several routes at once looks identical whether the
 * tab was being backgrounded mid-flight, the device dropped its connection, the
 * API origin was unreachable, or a deploy swapped out underneath the page. These
 * four fields tell those apart, and none of them is user data.
 */
function transportContext(apiOrigin = API_ORIGIN || "same-origin"): Record<string, unknown> {
  if (typeof window === "undefined") return {}
  return {
    // A fetch aborted because the page was hidden is browser behaviour, not a
    // backend fault. This is the leading hypothesis for the sub-250ms cluster.
    visibility_state: typeof document !== "undefined" ? document.visibilityState : undefined,
    browser_online: typeof navigator !== "undefined" ? navigator.onLine : undefined,
    // Cross-origin to the API subdomain vs same-origin through the rewrite is
    // the variable behind the routing question in #559. Origin only, no path.
    api_origin: apiOrigin,
    release: APP_RELEASE,
  }
}

/**
 * Report that a route which just failed has started working again.
 *
 * "405 failures" reads very differently depending on whether those requests
 * recovered on the next attempt or the user was stuck. A transport blip and a
 * real outage produce the same failure count, and only recovery separates them.
 * Emitted at most once per route per failure, so a healthy route is silent.
 */
export function noteApiSuccess(path: string, method?: string, apiOrigin = API_ORIGIN || "same-origin"): void {
  const route = normalizeApiRoute(path)
  const incident = originIncidents.get(apiOrigin)
  if (incident) {
    originIncidents.delete(apiOrigin)
    // Only an incident that was actually reported as origin-level gets an
    // origin-level recovery. A single route that blipped and came back is
    // already fully described by api_request_failed + api_request_recovered.
    if (incident.reported) capture("api_origin_recovered", {
      api_origin: apiOrigin,
      recovered_route: route,
      affected_route_count: incident.routes.size,
      ms_since_failure: Date.now() - incident.startedAt,
      ...transportContext(apiOrigin),
    })
  }
  if (!recentFailures.size) return
  const key = `${(method ?? "GET").toUpperCase()}:${route}`
  const failedAt = recentFailures.get(key)
  if (failedAt === undefined) return
  recentFailures.delete(key)
  capture("api_request_recovered", {
    route,
    method: (method ?? "GET").toUpperCase(),
    ms_since_failure: Date.now() - failedAt,
    // Keep the recovery on the same origin as its failure. Falling back to the
    // configured API origin here made same-origin Vercel recoveries look like
    // they had bypassed the rewrite and succeeded directly against Railway.
    ...transportContext(apiOrigin),
  })
}

/**
 * Why a request failed, from the browser's own error.
 *
 * A response arrives in two phases (status line, then body) and both can fail
 * for the same transport reasons. This rule used to be written once per phase,
 * so they disagreed: an aborted BODY read was reported as `invalid_response`
 * ("the server sent something malformed") while an aborted RESPONSE was
 * correctly reported as `cancelled`. React Query aborts superseded requests, so
 * every out-typed catalog search looked like a server defect on a 200.
 *
 * `fallback` is what the caller means by "nothing transport-level explains
 * this": "network" while awaiting the response, "invalid_response" while
 * reading the body.
 */
/**
 * Why a request failed, from its HTTP status.
 *
 * The status-to-kind rule lives here, beside the error-to-kind rule, because
 * both answer the same question and every caller has to agree on the answer.
 * It used to be private to `lib/api.ts`, so the advisor stream grew a second
 * copy that disagreed: a 400 reported as `invalid_response` ("the server sent
 * something malformed", unexpected) where the same 400 on any other route
 * reported as `validation` (expected). One classifier, one answer.
 */
export function httpFailureKind(status: number): ApiFailureKind {
  if (status === 401) return "auth"
  if (status === 400 || status === 409 || status === 422) return "validation"
  if (status >= 500) return "server"
  return "client"
}

export function transportFailureKind(
  error: unknown,
  fallback: ApiFailureKind,
): ApiFailureKind {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline"
  const name = error instanceof Error ? error.name : ""
  if (name === "AbortError") return "cancelled"
  if (name === "TimeoutError") return "timeout"
  // Browsers reject interrupted fetches and response-body reads with a
  // TypeError (Safari commonly says "Load failed"). During body parsing this
  // used to fall through to invalid_response, making a dropped connection look
  // like a malformed HTTP 200.
  if (error instanceof TypeError) return "network"
  return fallback
}

/**
 * Exception messages that come from code we do not ship.
 *
 * `capture_exceptions` reports every unhandled error on the page, including
 * ones thrown by browser extensions and in-app-browser bridges injected into
 * our document. Those are not defects we can fix, and they were the LOUDEST
 * thing in the exception feed: a Safari extension reading our schema.org
 * JSON-LD produced ~50 of 81 exceptions across 25 people, burying the real
 * ones.
 *
 * Matched on narrow, distinctive substrings rather than anything structural.
 * A stack with no in-app frame would be the more general signal, but PostHog
 * marks these frames `in_app: true`, so filtering on that would drop our own
 * errors too. Each entry is a specific third party, so a genuine AtlasRU bug
 * cannot silently match.
 */
const THIRD_PARTY_EXCEPTIONS = [
  // Extensions that parse the page's JSON-LD; we only ever WRITE @context.
  '["@context"]',
  "@context",
  // In-app browser / extension bridges injected into the document.
  "SCDynimacBridge",
  "window.webkit.messageHandlers",
  // Cross-origin script with no readable detail: zero diagnostic value.
  "Script error.",
  // Benign layout notification every browser emits; not an app failure.
  "ResizeObserver loop",
  // Outlook's link scanner opening an emailed link.
  "Object Not Found Matching Id",
]

// Where a browser puts extension code. Safari masks an extension script's URL
// entirely, so its frames arrive as `webkit-masked-url://hidden/`.
const EXTENSION_SCRIPT_URL = /^(webkit-masked-url|safari-web-extension|safari-extension|chrome-extension|moz-extension|ms-browser-extension):\/\//

/**
 * True when there is a stack and every frame in it runs in extension code, so
 * none of it is ours. One frame from our bundle keeps the exception: an
 * extension calling into our code can still expose a real bug. This catches
 * extensions whose messages we could never list in advance (#767).
 */
function thrownEntirelyByExtension(list: unknown): boolean {
  if (!Array.isArray(list)) return false
  let frames = 0
  for (const entry of list) {
    if (typeof entry !== "object" || entry === null) continue
    const stacktrace = (entry as { stacktrace?: unknown }).stacktrace
    if (typeof stacktrace !== "object" || stacktrace === null) continue
    const entryFrames = (stacktrace as { frames?: unknown }).frames
    if (!Array.isArray(entryFrames)) continue
    for (const frame of entryFrames) {
      const filename = typeof frame === "object" && frame !== null
        ? (frame as { filename?: unknown }).filename
        : undefined
      if (typeof filename !== "string" || !EXTENSION_SCRIPT_URL.test(filename)) return false
      frames += 1
    }
  }
  return frames > 0
}

/**
 * Whether an exception came from code outside our bundle and should not be
 * reported. Reads the message out of either shape PostHog sends.
 */
export function isThirdPartyException(properties: Record<string, unknown>): boolean {
  const list = properties.$exception_list
  if (thrownEntirelyByExtension(list)) return true

  const messages: string[] = []
  if (Array.isArray(list)) {
    for (const entry of list) {
      if (typeof entry !== "object" || entry === null) continue
      const { type, value } = entry as { type?: unknown; value?: unknown }
      if (typeof type === "string") messages.push(type)
      if (typeof value === "string") messages.push(value)
    }
  }

  // captureException's Sentry-compatible bridge can provide a flat message,
  // while older posthog-js suppression payloads exposed $exception_values.
  // Accept both as compatibility fallbacks, but production autocapture uses
  // $exception_list above.
  const message = properties.$exception_message
  if (typeof message === "string") messages.push(message)
  const values = properties.$exception_values
  if (Array.isArray(values)) {
    messages.push(...values.filter((v): v is string => typeof v === "string"))
  } else if (typeof values === "string") {
    messages.push(values)
  }
  return messages.some((m) => THIRD_PARTY_EXCEPTIONS.some((sig) => m.includes(sig)))
}

export function resetAnalyticsRateLimitsForTest(): void {
  if (process.env.NODE_ENV === "test") {
    failureWindows.clear()
    recentFailures.clear()
    originIncidents.clear()
  }
}
