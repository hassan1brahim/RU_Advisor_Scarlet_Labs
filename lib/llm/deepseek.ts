import "server-only";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError, LlmResponseError } from "@/lib/llm/errors";
import { systemInstruction } from "@/lib/llm/prompt";
import { FINAL_ANSWER_NUDGE, hasToolMarkup } from "@/lib/llm/toolMarkup";
import { toolDeclarations, type ToolRun } from "@/lib/tools/registry";

const API_URL = "https://api.deepseek.com/chat/completions";
// `deepseek-chat` was retired 2026-07-24; v4-flash is the explicit id.
const DEFAULT_MODEL = "deepseek-v4-flash";
const REQUEST_TIMEOUT_MS = 90_000;
// Multi-program questions need 5-8 rounds; 4 cut them off mid-research.
const MAX_TOOL_ROUNDS = 8;

interface DeepSeekToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

interface DeepSeekMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: DeepSeekToolCall[];
  tool_call_id?: string;
}

interface DeepSeekResponse {
  choices?: { message?: { content?: string | null; tool_calls?: DeepSeekToolCall[] } }[];
  error?: { message?: string };
}

function apiKey(): string {
  const key = process.env.DEEPSEEK_API_KEY?.trim();
  if (!key) throw new LlmConfigError("DEEPSEEK_API_KEY is not configured.");
  return key;
}

function modelName(): string {
  return process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_MODEL;
}

// v4-flash is a reasoning model: "none" answers in ~2 s instead of ~17 s (measured in AtlasRU).
function reasoningEffort(): string {
  return process.env.DEEPSEEK_REASONING_EFFORT?.trim() || "none";
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function requestDeepSeek(messages: DeepSeekMessage[], allowTools: boolean) {
  let response: Response;
  try {
    response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey()}` },
      body: JSON.stringify({
        model: modelName(),
        messages,
        reasoning_effort: reasoningEffort(),
        ...(allowTools && {
          tools: toolDeclarations().map((d) => ({ type: "function", function: d })),
          tool_choice: "auto",
        }),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error: unknown) {
    if (error instanceof LlmConfigError) throw error;
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new LlmResponseError("DeepSeek request timed out.");
    }
    throw new LlmResponseError("DeepSeek is not reachable.");
  }

  const raw = await response.text();
  let data: DeepSeekResponse = {};
  try {
    data = raw ? (JSON.parse(raw) as DeepSeekResponse) : {};
  } catch {
    throw new LlmResponseError("DeepSeek returned a non-JSON response.");
  }
  if (!response.ok) {
    throw new LlmResponseError(`DeepSeek request failed (${response.status}): ${data.error?.message ?? "no detail"}`);
  }
  return data.choices?.[0]?.message;
}

export async function generateDeepSeekChatReply(
  history: ChatMessage[],
  latestUserMessage: string,
  run: ToolRun,
): Promise<string> {
  const webSearch = toolDeclarations().some((d) => d.name === "web_search");
  const messages: DeepSeekMessage[] = [
    { role: "system", content: systemInstruction(webSearch) },
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: latestUserMessage },
  ];

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    // On the last round tools are withheld, and the model is told so, or it writes a tool call as text.
    const allowTools = round < MAX_TOOL_ROUNDS;
    if (!allowTools) messages.push({ role: "user", content: FINAL_ANSWER_NUDGE });
    const message = await requestDeepSeek(messages, allowTools);

    const calls = message?.tool_calls;
    if (allowTools && calls && calls.length > 0) {
      // Only content + tool_calls go back; reasoning_content would be re-billed as prompt tokens.
      messages.push({ role: "assistant", content: message?.content ?? null, tool_calls: calls });
      for (const call of calls) {
        const output = await run.call(call.function.name, parseArgs(call.function.arguments));
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(output) });
      }
      continue;
    }

    const text = message?.content?.trim();
    if (!text) throw new LlmResponseError("DeepSeek returned an empty response.");
    if (!hasToolMarkup(text)) return text;

    // Tool markup is never shown: ask once more for a plain answer with tools withheld.
    messages.push({ role: "user", content: FINAL_ANSWER_NUDGE });
    const retry = (await requestDeepSeek(messages, false))?.content?.trim();
    if (retry && !hasToolMarkup(retry)) return retry;
    throw new LlmResponseError("DeepSeek did not produce an answer.");
  }

  throw new LlmResponseError("DeepSeek did not produce an answer.");
}
