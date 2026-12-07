import "server-only";

import { LlmResponseError } from "@/lib/llm/errors";
import { FINAL_ANSWER_NUDGE, hasToolMarkup } from "@/lib/llm/toolMarkup";
import type { ToolRun } from "@/lib/tools/registry";

/** Tool rounds per answer. Multi-program questions need 5-8; 4 cut them off mid-research. */
export const MAX_TOOL_ROUNDS = 8;

export interface ToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ModelTurn {
  text: string;
  calls: ToolCall[];
}

/** One provider's side of the conversation: it sends requests and keeps messages in its own format. */
export interface ChatBackend {
  /** Shown in errors, e.g. "Ollama". */
  name: string;
  maxRounds?: number;
  send(allowTools: boolean): Promise<ModelTurn>;
  /** Appends the model's tool-calling turn and each call's output. */
  addToolResults(turn: ModelTurn, outputs: unknown[]): void;
  addUserMessage(text: string): void;
}

/** Parses tool arguments that arrive as a JSON string; anything unusable becomes {}. */
export function parseArgs(raw: unknown): Record<string, unknown> {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/**
 * Asks the model, runs the tools it calls, and repeats until it answers in text.
 * On the last round tools are withheld and the model is told so; tool-call markup is never returned as an answer.
 */
export async function runToolLoop(backend: ChatBackend, run: ToolRun): Promise<string> {
  const maxRounds = backend.maxRounds ?? MAX_TOOL_ROUNDS;

  for (let round = 0; round <= maxRounds; round++) {
    const allowTools = round < maxRounds;
    if (!allowTools) backend.addUserMessage(FINAL_ANSWER_NUDGE);
    const turn = await backend.send(allowTools);

    if (allowTools && turn.calls.length > 0) {
      const outputs: unknown[] = [];
      for (const call of turn.calls) outputs.push(await run.call(call.name, call.args));
      backend.addToolResults(turn, outputs);
      continue;
    }

    const text = turn.text.trim();
    if (!text) throw new LlmResponseError(`${backend.name} returned an empty response.`);
    if (!hasToolMarkup(text)) return text;

    // The model wrote a tool call as text: ask once more for a plain answer, tools withheld.
    if (allowTools) backend.addUserMessage(FINAL_ANSWER_NUDGE);
    const retry = (await backend.send(false)).text.trim();
    if (retry && !hasToolMarkup(retry)) return retry;
    break;
  }

  throw new LlmResponseError(`${backend.name} did not produce an answer.`);
}
