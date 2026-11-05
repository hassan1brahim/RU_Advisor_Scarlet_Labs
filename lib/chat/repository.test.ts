import { describe, expect, it } from "vitest";

import {
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_LENGTH,
  clipHistory,
  normalizeHistory,
} from "@/lib/chat/repository";

describe("normalizeHistory", () => {
  it("returns an empty array for missing messages", () => {
    expect(normalizeHistory(undefined)).toEqual([]);
    expect(normalizeHistory(null)).toEqual([]);
  });

  it("accepts a valid user/assistant mix", () => {
    expect(
      normalizeHistory([
        { role: "user", content: " Hello " },
        { role: "assistant", content: "Hi" },
      ]),
    ).toEqual([
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi" },
    ]);
  });

  it("skips blank content entries", () => {
    expect(
      normalizeHistory([
        { role: "user", content: "   " },
        { role: "assistant", content: "kept" },
      ]),
    ).toEqual([{ role: "assistant", content: "kept" }]);
  });

  it("rejects a non-array messages value", () => {
    expect(() => normalizeHistory("nope")).toThrow("messages must be an array.");
  });

  it("rejects invalid roles", () => {
    expect(() =>
      normalizeHistory([{ role: "system", content: "x" }]),
    ).toThrow('each messages entry role must be "user" or "assistant".');
  });

  it("rejects non-object entries", () => {
    expect(() => normalizeHistory([null])).toThrow(
      "each messages entry must be an object.",
    );
  });

  it("rejects non-string content", () => {
    expect(() =>
      normalizeHistory([{ role: "user", content: 12 }]),
    ).toThrow("each messages entry content must be a string.");
  });

  it("rejects oversize message content", () => {
    expect(() =>
      normalizeHistory([
        { role: "user", content: "x".repeat(MAX_MESSAGE_LENGTH + 1) },
      ]),
    ).toThrow(
      `each messages entry content must be at most ${MAX_MESSAGE_LENGTH} characters.`,
    );
  });

  it("keeps only the most recent turns when history exceeds the limit", () => {
    const messages = Array.from({ length: MAX_HISTORY_MESSAGES + 2 }, (_, i) => ({
      role: i % 2 === 0 ? ("user" as const) : ("assistant" as const),
      content: `turn-${i}`,
    }));

    const clipped = normalizeHistory(messages);
    expect(clipped).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(clipped[0]?.content).toBe("turn-2");
    expect(clipped.at(-1)?.content).toBe(`turn-${MAX_HISTORY_MESSAGES + 1}`);
  });

  it("clipHistory returns the last N messages", () => {
    const messages = [
      { role: "user" as const, content: "a" },
      { role: "assistant" as const, content: "b" },
      { role: "user" as const, content: "c" },
    ];
    expect(clipHistory(messages, 2)).toEqual([
      { role: "assistant", content: "b" },
      { role: "user", content: "c" },
    ]);
  });
});
