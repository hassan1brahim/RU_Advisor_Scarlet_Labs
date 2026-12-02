// Direct backend origin used only for streaming responses.
//
// In prod, set NEXT_PUBLIC_API_BASE to the API subdomain (e.g.
// https://api.atlasru.com) so requests hit the backend DIRECTLY instead of going
// through the Next.js `/api` rewrite on Vercel — that rewrite buffers streaming
// (SSE) responses, which broke the advisor's live token streaming. Hitting the
// backend origin directly restores real streaming for that endpoint; ordinary
// JSON requests continue through the same-origin rewrite.
//
// Unset (local/dev, and any preview without the env) => empty origin, so requests
// stay same-origin ("/api/...") and go through the rewrite exactly as before.
//
// Cross-origin requests to the subdomain require `credentials: "include"` (below)
// plus a cookie scoped to the shared parent domain (COOKIE_DOMAIN on the server).
export const API_ORIGIN = process.env.NEXT_PUBLIC_API_BASE?.replace(/\/$/, "") || ""

/** Ordinary API requests stay same-origin and can use the service worker. */
export function apiUrl(path: string): string {
  return path.startsWith("/") ? path : `/${path}`
}

/** Advisor SSE bypasses the buffering rewrite when a direct origin is set. */
export function advisorStreamUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`
  return `/api/engine${normalized}`
}

export const ADVISOR_STREAM_ORIGIN = API_ORIGIN || "same-origin"

/**
 * fetch() options every API call needs so the session cookie flows cross-origin
 * to the API subdomain. Harmless same-origin. Spread LAST so an explicit caller
 * override still wins on other fields.
 */
export const WITH_CREDENTIALS: RequestInit = { credentials: "include" }
