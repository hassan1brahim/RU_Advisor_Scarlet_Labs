import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { LlmResponseError } from "./errors";
import { MAX_TOOL_ROUNDS, parseArgs, runToolLoop, type ChatBackend, type ModelTurn } from "./loop";
import { FINAL_ANSWER_NUDGE } from "./toolMarkup";
import type { ToolRun } from "@/lib/tools/registry";

/** A backend that replays scripted turns and records what the loop did. */
function scripted(turns: ModelTurn[], maxRounds?: number) {
  const sent: boolean[] = [];
  const userMessages: string[] = [];
  const toolResults: unknown[][] = [];
  const backend: ChatBackend = {
    name: "Test",
    maxRounds,
    async send(allowTools) {
      sent.push(allowTools);
      return turns.shift() ?? { text: "", calls: [] };
    },
    addToolResults: (_turn, outputs) => toolResults.push(outputs),
    addUserMessage: (text) => userMessages.push(text),
  };
  return { backend, sent, userMessages, toolResults };
}

function fakeRun() {
  const call = vi.fn(async (name: string) => ({ tool: name }));
  return { run: { call } as unknown as ToolRun, call };
}

const toolTurn: ModelTurn = { text: "", calls: [{ name: "search_courses", args: { query: "211" } }] };

describe("runToolLoop", () => {
  it("returns a text answer without calling tools", async () => {
    const { backend } = scripted([{ text: "  Hello  ", calls: [] }]);
    const { run, call } = fakeRun();
    await expect(runToolLoop(backend, run)).resolves.toBe("Hello");
    expect(call).not.toHaveBeenCalled();
  });

  it("runs each tool call and hands the outputs back", async () => {
    const s = scripted([toolTurn, { text: "Done", calls: [] }]);
    const { run, call } = fakeRun();
    await expect(runToolLoop(s.backend, run)).resolves.toBe("Done");
    expect(call).toHaveBeenCalledWith("search_courses", { query: "211" });
    expect(s.toolResults).toEqual([[{ tool: "search_courses" }]]);
  });

  it("withholds tools on the last round and says so", async () => {
    const s = scripted([toolTurn, toolTurn, { text: "Best answer", calls: [] }], 2);
    await expect(runToolLoop(s.backend, fakeRun().run)).resolves.toBe("Best answer");
    expect(s.sent).toEqual([true, true, false]);
    expect(s.userMessages).toEqual([FINAL_ANSWER_NUDGE]);
  });

  it("uses MAX_TOOL_ROUNDS when the backend sets no limit", async () => {
    const s = scripted([...Array(MAX_TOOL_ROUNDS).fill(toolTurn), { text: "ok", calls: [] }]);
    await runToolLoop(s.backend, fakeRun().run);
    expect(s.sent).toHaveLength(MAX_TOOL_ROUNDS + 1);
  });

  it("never returns tool-call markup, and retries once without tools", async () => {
    const s = scripted([{ text: "<tool_call>search</tool_call>", calls: [] }, { text: "Plain answer", calls: [] }]);
    await expect(runToolLoop(s.backend, fakeRun().run)).resolves.toBe("Plain answer");
    expect(s.sent).toEqual([true, false]);
  });

  it("fails when the retry is still markup", async () => {
    const s = scripted([{ text: "<tool_call>a</tool_call>", calls: [] }, { text: "<invoke>b</invoke>", calls: [] }]);
    await expect(runToolLoop(s.backend, fakeRun().run)).rejects.toThrow("Test did not produce an answer.");
  });

  it("fails on an empty answer", async () => {
    const s = scripted([{ text: "   ", calls: [] }]);
    await expect(runToolLoop(s.backend, fakeRun().run)).rejects.toBeInstanceOf(LlmResponseError);
  });
});

describe("parseArgs", () => {
  it("accepts objects and JSON strings, and turns anything else into {}", () => {
    expect(parseArgs({ a: 1 })).toEqual({ a: 1 });
    expect(parseArgs('{"a":1}')).toEqual({ a: 1 });
    expect(parseArgs("not json")).toEqual({});
    expect(parseArgs("[1,2]")).toEqual({});
    expect(parseArgs(undefined)).toEqual({});
  });
});
