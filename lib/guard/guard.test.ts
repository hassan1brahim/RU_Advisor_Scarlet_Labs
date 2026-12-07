import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { importAllowed } from "./importSecret";
import { __resetChatLimits, takeChatSlot, takeGuestSlot, visitorKey } from "./rateLimit";

describe("takeChatSlot", () => {
  const HOUR = 60 * 60 * 1000;

  beforeEach(() => {
    __resetChatLimits();
    vi.stubEnv("CHAT_LIMIT_PER_IP", "2");
    vi.stubEnv("CHAT_GLOBAL_LIMIT", "3");
    vi.stubEnv("CHAT_GLOBAL_WINDOW_HOURS", "5");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("limits one visitor per 10 minutes, then lets them back in", () => {
    const t = 1_000_000;
    expect(takeChatSlot("a", t).ok).toBe(true);
    expect(takeChatSlot("a", t).ok).toBe(true);
    expect(takeChatSlot("a", t)).toMatchObject({ ok: false, reason: "visitor" });
    expect(takeChatSlot("a", t + 10 * 60 * 1000).ok).toBe(true);
  });

  it("caps everyone together within the window", () => {
    const t = 1_000_000;
    expect(takeChatSlot("a", t).ok).toBe(true);
    expect(takeChatSlot("b", t).ok).toBe(true);
    expect(takeChatSlot("c", t).ok).toBe(true);
    expect(takeChatSlot("d", t)).toMatchObject({ ok: false, reason: "global", retryAfterSeconds: 5 * 3600 });
  });

  it("never allows more than the limit in any 5-hour span, even across a boundary", () => {
    const t = 1_000_000;
    // 3 requests just before the 5-hour mark of the first one...
    expect(takeChatSlot("a", t).ok).toBe(true);
    expect(takeChatSlot("b", t + 5 * HOUR - 2).ok).toBe(true);
    expect(takeChatSlot("c", t + 5 * HOUR - 1).ok).toBe(true);
    // ...only the first one has aged out at exactly 5 h, so one slot frees, not three.
    expect(takeChatSlot("d", t + 5 * HOUR).ok).toBe(true);
    expect(takeChatSlot("e", t + 5 * HOUR)).toMatchObject({ ok: false, reason: "global" });
  });

  it("does not count refused requests", () => {
    const t = 1_000_000;
    takeChatSlot("a", t);
    takeChatSlot("a", t);
    for (let i = 0; i < 10; i++) takeChatSlot("a", t); // refused by the visitor limit
    expect(takeChatSlot("b", t).ok).toBe(true);
  });
});

describe("importAllowed", () => {
  afterEach(() => vi.unstubAllEnvs());
  const req = (secret?: string) =>
    new Request("http://x/api/soc/import", { method: "POST", headers: secret ? { "x-import-secret": secret } : {} });

  it("needs the matching secret when one is set", () => {
    vi.stubEnv("IMPORT_SECRET", "s3cret");
    expect(importAllowed(req("s3cret"))).toBe(true);
    expect(importAllowed(req("wrong"))).toBe(false);
    expect(importAllowed(req())).toBe(false);
  });

  it("refuses in production when no secret is configured", () => {
    vi.stubEnv("IMPORT_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(importAllowed(req())).toBe(false);
  });
});

describe("takeGuestSlot", () => {
  beforeEach(() => __resetChatLimits());

  it("allows 30 new guests per visitor an hour, then frees up", () => {
    const t = 1_000_000;
    for (let i = 0; i < 30; i++) expect(takeGuestSlot("a", t).ok).toBe(true);
    expect(takeGuestSlot("a", t).ok).toBe(false);
    expect(takeGuestSlot("b", t).ok).toBe(true);
    expect(takeGuestSlot("a", t + 60 * 60 * 1000).ok).toBe(true);
  });
});

describe("visitorKey", () => {
  const req = (headers: Record<string, string>) => new Request("http://x", { headers });

  it("uses the address the proxy appended, not one the client sent", () => {
    expect(visitorKey(req({ "x-forwarded-for": "1.1.1.1, 9.9.9.9" }))).toBe("9.9.9.9");
    expect(visitorKey(req({ "x-forwarded-for": "9.9.9.9" }))).toBe("9.9.9.9");
  });

  it("falls back to x-real-ip, then one shared bucket", () => {
    expect(visitorKey(req({ "x-real-ip": "8.8.8.8" }))).toBe("8.8.8.8");
    expect(visitorKey(req({}))).toBe("unknown");
  });
});
