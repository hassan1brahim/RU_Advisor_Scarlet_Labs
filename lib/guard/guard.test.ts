import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { importAllowed } from "./importSecret";
import { __resetChatLimits, takeChatSlot } from "./rateLimit";

describe("takeChatSlot", () => {
  beforeEach(() => {
    __resetChatLimits();
    vi.stubEnv("CHAT_LIMIT_PER_IP", "2");
    vi.stubEnv("CHAT_DAILY_LIMIT", "3");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("limits one visitor per 10 minutes, then lets them back in", () => {
    const t = 1_000_000;
    expect(takeChatSlot("a", t).ok).toBe(true);
    expect(takeChatSlot("a", t).ok).toBe(true);
    expect(takeChatSlot("a", t)).toMatchObject({ ok: false, reason: "visitor" });
    expect(takeChatSlot("a", t + 10 * 60 * 1000).ok).toBe(true);
  });

  it("caps everyone together per day", () => {
    const t = 1_000_000;
    expect(takeChatSlot("a", t).ok).toBe(true);
    expect(takeChatSlot("b", t).ok).toBe(true);
    expect(takeChatSlot("c", t).ok).toBe(true);
    expect(takeChatSlot("d", t)).toMatchObject({ ok: false, reason: "daily" });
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
