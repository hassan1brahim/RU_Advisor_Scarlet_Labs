import "server-only";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError, LlmResponseError } from "@/lib/llm/errors";
import { parseArgs, runToolLoop, type ChatBackend, type ModelTurn } from "@/lib/llm/loop";
import { systemInstruction } from "@/lib/llm/prompt";
import { toolDeclarations, type ToolRun } from "@/lib/tools/registry";

const DEFAULT_BASE_URL = "http://127.0.0.1:11434";
const DEFAULT_MODEL = "hf.co/Qwen/Qwen3-4B-GGUF:Q4_K_M";
const REQUEST_TIMEOUT_MS = 300_000;
// Fewer rounds than hosted models: tool output has to fit a local model's 8k context.
const MAX_TOOL_ROUNDS = 4;

interface OllamaToolCall {
  function: { name: string; arguments?: Record<string, unknown> | string };
}

interface OllamaMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: OllamaToolCall[];
  tool_name?: string;
}

interface OllamaResponse {
  message?: { content?: string; tool_calls?: OllamaToolCall[] };
  error?: string;
}

function baseUrl(): string {
  return (process.env.OLLAMA_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/$/, "");
}

function modelName(): string {
  return process.env.OLLAMA_MODEL?.trim() || DEFAULT_MODEL;
}

/** Remove Qwen-style thinking blocks if the model still emits them. */
function stripThinking(text: string): string {
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "");

  // Some Qwen builds omit the opening tag and only emit a closing marker.
  const closeTag = "</think>";
  const closeIdx = cleaned.toLowerCase().lastIndexOf(closeTag);
  if (closeIdx !== -1) cleaned = cleaned.slice(closeIdx + closeTag.length);

  return cleaned.replace(/^\s*Thinking\.[\s\S]*?\.\.\.done thinking\.\s*/i, "").trim();
}

async function requestOllama(messages: OllamaMessage[], allowTools: boolean): Promise<OllamaResponse["message"]> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl()}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modelName(),
        messages,
        stream: false,
        think: false,
        keep_alive: "30m",
        options: { num_ctx: 8192 },
        ...(allowTools && {
          tools: toolDeclarations().map((d) => ({ type: "function", function: d })),
        }),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new LlmResponseError("Ollama request timed out.");
    }
    throw new LlmConfigError("Ollama is not reachable. Start Ollama and check OLLAMA_BASE_URL.");
  }

  const raw = await response.text();
  let data: OllamaResponse = {};
  try {
    data = raw ? (JSON.parse(raw) as OllamaResponse) : {};
  } catch {
    throw new LlmResponseError("Ollama returned a non-JSON response.");
  }
  if (!response.ok) {
    throw new LlmResponseError(`Ollama request failed: ${data.error || raw || response.statusText}`);
  }
  return data.message;
}

export async function generateOllamaChatReply(
  history: ChatMessage[],
  latestUserMessage: string,
  run: ToolRun,
): Promise<string> {
  const webSearch = toolDeclarations().some((d) => d.name === "web_search");
  const messages: OllamaMessage[] = [
    { role: "system", content: systemInstruction(webSearch) },
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: latestUserMessage },
  ];
  let rawCalls: OllamaToolCall[] = [];

  const backend: ChatBackend = {
    name: "Ollama",
    maxRounds: MAX_TOOL_ROUNDS,
    async send(allowTools): Promise<ModelTurn> {
      const message = await requestOllama(messages, allowTools);
      rawCalls = message?.tool_calls ?? [];
      return {
        text: stripThinking(message?.content ?? ""),
        calls: rawCalls.map((c) => ({ name: c.function.name, args: parseArgs(c.function.arguments) })),
      };
    },
    addToolResults(turn, outputs) {
      messages.push({ role: "assistant", content: turn.text, tool_calls: rawCalls });
      turn.calls.forEach((call, i) =>
        messages.push({ role: "tool", tool_name: call.name, content: JSON.stringify(outputs[i]) }),
      );
    },
    addUserMessage(text) {
      messages.push({ role: "user", content: text });
    },
  };

  return runToolLoop(backend, run);
}
