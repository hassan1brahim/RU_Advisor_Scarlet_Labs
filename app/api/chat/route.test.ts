import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateChatReply, LlmConfigError, LlmResponseError } = vi.hoisted(() => {
  class LlmConfigError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "LlmConfigError";
    }
  }

  class LlmResponseError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "LlmResponseError";
    }
  }

  return {
    generateChatReply: vi.fn(),
    LlmConfigError,
    LlmResponseError,
  };
});

vi.mock("@/lib/llm", () => ({
  generateChatReply,
  LlmConfigError,
  LlmResponseError,
}));

import { POST } from "@/app/api/chat/route";
import { __resetChatLimits } from "@/lib/guard/rateLimit";

function jsonRequest(body: unknown) {
  return new Request("http://localhost:3000/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/chat", () => {
  beforeEach(() => {
    __resetChatLimits();
    generateChatReply.mockReset();
  });

  it("Scenario A: returns an answer for the first message", async () => {
    generateChatReply.mockResolvedValue({ answer: "Hello from RUAdvisor.", steps: [] });

    const response = await POST(jsonRequest({ message: "What is RUAdvisor?" }));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({ answer: "Hello from RUAdvisor.", steps: [] });
    expect(generateChatReply).toHaveBeenCalledWith([], "What is RUAdvisor?");
  });

  it("Scenario B: forwards prior messages for a follow-up", async () => {
    generateChatReply.mockResolvedValue({ answer: "You asked about advising.", steps: [] });
    const history = [
      { role: "user", content: "What is RUAdvisor?" },
      { role: "assistant", content: "An advising assistant." },
    ];

    const response = await POST(
      jsonRequest({
        message: "Say that again briefly.",
        messages: history,
      }),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.answer).toBe("You asked about advising.");
    expect(generateChatReply).toHaveBeenCalledWith(history, "Say that again briefly.");
  });

  it("Scenario C: keeps independent histories across requests", async () => {
    generateChatReply
      .mockResolvedValueOnce({ answer: "Answer A", steps: [] })
      .mockResolvedValueOnce({ answer: "Answer B", steps: [] });

    const first = await POST(
      jsonRequest({
        message: "Follow A",
        messages: [{ role: "user", content: "Thread A" }],
      }),
    );
    const second = await POST(
      jsonRequest({
        message: "Follow B",
        messages: [{ role: "user", content: "Thread B" }],
      }),
    );

    expect((await first.json()).answer).toBe("Answer A");
    expect((await second.json()).answer).toBe("Answer B");
    expect(generateChatReply.mock.calls[0]).toEqual([
      [{ role: "user", content: "Thread A" }],
      "Follow A",
    ]);
    expect(generateChatReply.mock.calls[1]).toEqual([
      [{ role: "user", content: "Thread B" }],
      "Follow B",
    ]);
  });

  it("Scenario D: rejects malformed JSON", async () => {
    const response = await POST(
      new Request("http://localhost:3000/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-json",
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Request body must be JSON." });
  });

  it("Scenario D: rejects invalid messages", async () => {
    const response = await POST(
      jsonRequest({ message: "Hi", messages: { role: "user" } }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "messages must be an array." });
  });

  it("Scenario D: clips oversized history to the most recent 40 turns", async () => {
    generateChatReply.mockResolvedValue({ answer: "Still works.", steps: [] });
    const messages = Array.from({ length: 41 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      content: `m-${i}`,
    }));

    const response = await POST(jsonRequest({ message: "More", messages }));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({ answer: "Still works.", steps: [] });
    expect(generateChatReply.mock.calls[0][0]).toHaveLength(40);
    expect(generateChatReply.mock.calls[0][0][0]).toEqual({
      role: "assistant",
      content: "m-1",
    });
    expect(generateChatReply.mock.calls[0][1]).toBe("More");
  });

  it("Scenario D: maps LlmConfigError to 503", async () => {
    generateChatReply.mockRejectedValue(
      new LlmConfigError("GEMINI_API_KEY is not configured."),
    );

    const response = await POST(jsonRequest({ message: "Hi" }));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "GEMINI_API_KEY is not configured.",
    });
  });

  it("Scenario D: maps LlmResponseError to 502", async () => {
    generateChatReply.mockRejectedValue(
      new LlmResponseError("Ollama returned an empty response."),
    );

    const response = await POST(jsonRequest({ message: "Hi" }));

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "Ollama returned an empty response.",
    });
  });
});
