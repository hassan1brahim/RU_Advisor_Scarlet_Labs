import "server-only";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError, LlmResponseError } from "@/lib/llm/errors";
import { parseArgs, runToolLoop, type ChatBackend, type ModelTurn } from "@/lib/llm/loop";
import { systemInstruction } from "@/lib/llm/prompt";
import { toolDeclarations, type ToolRun } from "@/lib/tools/registry";

const API_URL = "https://api.deepseek.com/chat/completions";
// `deepseek-chat` was retired 2026-07-24; v4-flash is the explicit id.
const DEFAULT_MODEL = "deepseek-v4-flash";
const REQUEST_TIMEOUT_MS = 90_000;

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

// v4-flash is a reasoning model: "none" answers in about 2 s instead of about 17 s.
function reasoningEffort(): string {
  return process.env.DEEPSEEK_REASONING_EFFORT?.trim() || "none";
}

async function requestDeepSeek(messages: DeepSeekMessage[], allowTools: boolean) {
  const key = apiKey();
  let response: Response;
  try {
    response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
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
  let rawCalls: DeepSeekToolCall[] = [];

  const backend: ChatBackend = {
    name: "DeepSeek",
    async send(allowTools): Promise<ModelTurn> {
      const message = await requestDeepSeek(messages, allowTools);
      rawCalls = message?.tool_calls ?? [];
      return {
        text: message?.content ?? "",
        calls: rawCalls.map((c) => ({ id: c.id, name: c.function.name, args: parseArgs(c.function.arguments) })),
      };
    },
    addToolResults(turn, outputs) {
      // Only content + tool_calls go back; reasoning_content would be billed again as prompt tokens.
      messages.push({ role: "assistant", content: turn.text || null, tool_calls: rawCalls });
      turn.calls.forEach((call, i) =>
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(outputs[i]) }),
      );
    },
    addUserMessage(text) {
      messages.push({ role: "user", content: text });
    },
  };

  return runToolLoop(backend, run);
}
