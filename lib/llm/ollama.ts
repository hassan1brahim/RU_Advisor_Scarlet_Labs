import "server-only";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError, LlmResponseError } from "@/lib/llm/errors";
import { SYSTEM_INSTRUCTION } from "@/lib/llm/prompt";
import {
  handleWebSearchTool,
  webSearchPromptInstruction,
  webSearchToolDeclaration,
} from "@/lib/websearch/tool";
import type { WebResult } from "@/lib/websearch/types";

const DEFAULT_BASE_URL = "http://127.0.0.1:11434";
const DEFAULT_MODEL = "hf.co/Qwen/Qwen3-4B-GGUF:Q4_K_M";
const REQUEST_TIMEOUT_MS = 300_000;
const MAX_TOOL_ROUNDS = 3;
const MAX_RESULTS_TO_MODEL = 3;
const MAX_EXCERPT_TO_MODEL = 200;

interface OllamaToolCall {
  function: { name: string; arguments?: Record<string, unknown> | string };
}

interface OllamaChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: OllamaToolCall[];
  tool_name?: string;
}

interface OllamaChatResponse {
  message?: {
    content?: string;
    tool_calls?: OllamaToolCall[];
  };
  error?: string;
}

function baseUrl(): string {
  return (process.env.OLLAMA_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/$/, "");
}

function modelName(): string {
  return process.env.OLLAMA_MODEL?.trim() || DEFAULT_MODEL;
}

function webSearchEnabled(): boolean {
  return process.env.WEB_SEARCH_TOOL_ENABLED?.trim().toLowerCase() !== "false";
}

function toOllamaMessages(
  history: ChatMessage[],
  latestUserMessage: string,
): OllamaChatMessage[] {
  const system = webSearchEnabled()
    ? `${SYSTEM_INSTRUCTION} ${webSearchPromptInstruction}`
    : SYSTEM_INSTRUCTION;

  const messages: OllamaChatMessage[] = [{ role: "system", content: system }];

  for (const message of history) {
    messages.push({
      role: message.role === "assistant" ? "assistant" : "user",
      content: message.content,
    });
  }

  messages.push({ role: "user", content: latestUserMessage });
  return messages;
}

function parseToolArgs(raw: Record<string, unknown> | string | undefined): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw !== "string") return raw;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Sources are appended by code from the real search results, never written by the model. */
function formatSources(sources: WebResult[]): string {
  if (sources.length === 0) return "";
  const lines = sources.map((s) => `- ${s.title}: ${s.url} (${s.caveat})`);
  return `\n\nSources from web search (unofficial):\n${lines.join("\n")}`;
}

/** Remove Qwen-style thinking blocks if the model still emits them. */
export function stripThinking(text: string): string {
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "");

  // Some Qwen builds omit the opening tag and only emit a closing marker.
  const closeTag = "</think>";
  const closeIdx = cleaned.toLowerCase().lastIndexOf(closeTag);
  if (closeIdx !== -1) {
    cleaned = cleaned.slice(closeIdx + closeTag.length);
  }

  return cleaned
    .replace(/^\s*Thinking\.[\s\S]*?\.\.\.done thinking\.\s*/i, "")
    .trim();
}

/** One request to Ollama's /api/chat, with the existing timeout and error mapping. */
async function requestOllama(
  messages: OllamaChatMessage[],
  allowTools: boolean,
): Promise<OllamaChatResponse["message"]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl()}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modelName(),
        messages,
        stream: false,
        think: false,
        keep_alive: "30m",
        options: {num_ctx:8192},
        ...(allowTools && {
          tools: [{ type: "function", function: webSearchToolDeclaration }],
        }),
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    const raw = await response.text();
    let data: OllamaChatResponse = {};
    if (raw) {
      try {
        data = JSON.parse(raw) as OllamaChatResponse;
      } catch {
        throw new LlmResponseError("Ollama returned a non-JSON response.");
      }
    }

    if (!response.ok) {
      const detail = data.error || raw || response.statusText;
      throw new LlmResponseError(`Ollama request failed: ${detail}`);
    }

    return data.message;
  } catch (error: unknown) {
    if (error instanceof LlmConfigError || error instanceof LlmResponseError) {
      throw error;
    }

    if (error instanceof Error && error.name === "AbortError") {
      throw new LlmResponseError("Ollama request timed out.");
    }

    const message = error instanceof Error ? error.message : "";
    if (
      message.includes("ECONNREFUSED") ||
      message.includes("fetch failed") ||
      message.includes("ENOTFOUND")
    ) {
      throw new LlmConfigError(
        "Ollama is not reachable. Start Ollama and ensure OLLAMA_BASE_URL is correct.",
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateOllamaChatReply(
  history: ChatMessage[],
  latestUserMessage: string,
): Promise<string> {
  const messages = toOllamaMessages(history, latestUserMessage);
  const toolsEnabled = webSearchEnabled();
  const sources = new Map<string, WebResult>();

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    // On the last round tools are withheld so the model must answer in text.
    const allowTools = toolsEnabled && round < MAX_TOOL_ROUNDS;
    const message = await requestOllama(messages, allowTools);

    const calls = message?.tool_calls;
    if (allowTools && calls && calls.length > 0) {
      messages.push({
        role: "assistant",
        content: message?.content ?? "",
        tool_calls: calls,
      });

      for (const call of calls) {
        const name = call.function.name;
        if (name === webSearchToolDeclaration.name) {
          const result = await handleWebSearchTool(parseToolArgs(call.function.arguments));
          const shown = result.results.slice(0, MAX_RESULTS_TO_MODEL);
          for (const r of shown) sources.set(r.url, r);
          const compact = {
            status: result.status,
            message: result.message,
            notice: result.notice,
            results: shown.map((r) => ({
              title: r.title,
              url: r.url,
              sourceType: r.sourceType,
              excerpt: r.excerpt.slice(0, MAX_EXCERPT_TO_MODEL),
              caveat: r.caveat,
            })),
          };
          messages.push({ role: "tool", tool_name: name, content: JSON.stringify(compact) });
        } else {
          messages.push({
            role: "tool",
            tool_name: name,
            content: JSON.stringify({ error: "Unknown tool." }),
          });
        }
      }
      continue;
    }

    const text = stripThinking(message?.content ?? "");
    if (!text) {
      throw new LlmResponseError("Ollama returned an empty response.");
    }
    return text + formatSources([...sources.values()]);
  }

  throw new LlmResponseError("Ollama did not produce an answer.");
}