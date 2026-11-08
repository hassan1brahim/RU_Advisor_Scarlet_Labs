// In-memory limits for one server instance. Enough for a single Railway service; not shared across replicas.

interface Window {
  start: number;
  count: number;
}

export interface LimitResult {
  ok: boolean;
  retryAfterSeconds: number;
  reason?: "visitor" | "daily";
}

const WINDOW_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const g = globalThis as unknown as {
  __chatLimits?: { visitors: Map<string, Window>; day: Window };
};
const state = (g.__chatLimits ??= { visitors: new Map(), day: { start: 0, count: 0 } });

function envInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

export function __resetChatLimits() {
  state.visitors.clear();
  state.day = { start: 0, count: 0 };
}

/** Counts one chat request: at most CHAT_LIMIT_PER_IP per 10 min per visitor, CHAT_DAILY_LIMIT per day overall. */
export function takeChatSlot(visitor: string, now = Date.now()): LimitResult {
  const perVisitor = envInt("CHAT_LIMIT_PER_IP", 20);
  const daily = envInt("CHAT_DAILY_LIMIT", 300);

  if (now - state.day.start >= DAY_MS) state.day = { start: now, count: 0 };
  if (state.day.count >= daily) {
    return { ok: false, reason: "daily", retryAfterSeconds: Math.ceil((state.day.start + DAY_MS - now) / 1000) };
  }

  let window = state.visitors.get(visitor);
  if (!window || now - window.start >= WINDOW_MS) {
    window = { start: now, count: 0 };
    state.visitors.set(visitor, window);
  }
  if (window.count >= perVisitor) {
    return { ok: false, reason: "visitor", retryAfterSeconds: Math.ceil((window.start + WINDOW_MS - now) / 1000) };
  }

  window.count += 1;
  state.day.count += 1;
  if (state.visitors.size > 10_000) state.visitors.clear(); // keep memory bounded
  return { ok: true, retryAfterSeconds: 0 };
}

/** The client address Railway's proxy reports, or one shared bucket when there is none. */
export function visitorKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}
