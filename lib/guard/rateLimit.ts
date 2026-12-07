// In-memory limits for one server instance. Enough for a single Railway service; not shared across replicas.

interface Window {
  start: number;
  count: number;
}

interface LimitResult {
  ok: boolean;
  retryAfterSeconds: number;
  reason?: "visitor" | "global";
}

const VISITOR_WINDOW_MS = 10 * 60 * 1000;

const GUEST_WINDOW_MS = 60 * 60 * 1000;
// A first visit can make several parallel requests before the cookie is set, each creating a guest.
const GUESTS_PER_VISITOR = 30;

interface LimitState {
  visitors: Map<string, Window>;
  /** Times of accepted requests, oldest first. */
  accepted: number[];
  /** Planner guests created per visitor. */
  guests: Map<string, Window>;
}

// Versioned key: a dev hot reload keeps globalThis, so an older shape must not be reused.
const g = globalThis as unknown as { __chatLimitsV3?: LimitState };
const state: LimitState = (g.__chatLimitsV3 ??= { visitors: new Map(), accepted: [], guests: new Map() });

function envInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function __resetChatLimits() {
  state.visitors.clear();
  state.accepted = [];
  state.guests.clear();
}

/**
 * Counts one chat request. Two limits:
 * - CHAT_LIMIT_PER_IP per visitor per 10 minutes (default 20)
 * - CHAT_GLOBAL_LIMIT for everyone in ANY CHAT_GLOBAL_WINDOW_HOURS span (default 300 in 5 h).
 *   Sliding, not reset-based: a reset would let 300 land just before it and 300 just after.
 */
export function takeChatSlot(visitor: string, now = Date.now()): LimitResult {
  const perVisitor = envInt("CHAT_LIMIT_PER_IP", 20);
  const globalLimit = envInt("CHAT_GLOBAL_LIMIT", 300);
  const globalWindowMs = envInt("CHAT_GLOBAL_WINDOW_HOURS", 5) * 60 * 60 * 1000;

  // Drop accepted requests older than the window; what's left is the last N hours.
  const cutoff = now - globalWindowMs;
  let expired = 0;
  while (expired < state.accepted.length && state.accepted[expired] <= cutoff) expired++;
  if (expired > 0) state.accepted.splice(0, expired);

  if (state.accepted.length >= globalLimit) {
    // A slot frees up when the oldest request in the window turns N hours old.
    const oldest = state.accepted[state.accepted.length - globalLimit];
    return { ok: false, reason: "global", retryAfterSeconds: Math.ceil((oldest + globalWindowMs - now) / 1000) };
  }

  let window = state.visitors.get(visitor);
  if (!window || now - window.start >= VISITOR_WINDOW_MS) {
    window = { start: now, count: 0 };
    state.visitors.set(visitor, window);
  }
  if (window.count >= perVisitor) {
    return {
      ok: false,
      reason: "visitor",
      retryAfterSeconds: Math.ceil((window.start + VISITOR_WINDOW_MS - now) / 1000),
    };
  }

  window.count += 1;
  state.accepted.push(now);
  if (state.visitors.size > 10_000) state.visitors.clear(); // keep memory bounded
  return { ok: true, retryAfterSeconds: 0 };
}

/**
 * Counts one new planner guest. Each guest is a user on the planning engine, so a visitor may create
 * GUESTS_PER_VISITOR an hour.
 */
export function takeGuestSlot(visitor: string, now = Date.now()): LimitResult {
  let window = state.guests.get(visitor);
  if (!window || now - window.start >= GUEST_WINDOW_MS) {
    window = { start: now, count: 0 };
    state.guests.set(visitor, window);
  }
  if (window.count >= GUESTS_PER_VISITOR) {
    return { ok: false, reason: "visitor", retryAfterSeconds: Math.ceil((window.start + GUEST_WINDOW_MS - now) / 1000) };
  }
  window.count += 1;
  if (state.guests.size > 10_000) state.guests.clear(); // keep memory bounded
  return { ok: true, retryAfterSeconds: 0 };
}

/**
 * The client address added by the hosting proxy (the LAST X-Forwarded-For entry), or one shared bucket.
 * Earlier entries are whatever the client sent, so trusting them would let anyone pick a fresh address per request.
 */
export function visitorKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return forwarded?.at(-1) || request.headers.get("x-real-ip") || "unknown";
}
