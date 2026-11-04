import "server-only";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError, LlmResponseError } from "@/lib/llm/errors";
import { SYSTEM_INSTRUCTION } from "@/lib/llm/prompt";

const DEFAULT_BASE_URL = "http://127.0.0.1:11434";
const DEFAULT_MODEL = "hf.co/Qwen/Qwen3-4B-GGUF:Q4_K_M";
const REQUEST_TIMEOUT_MS = 120_000;

interface OllamaChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface OllamaChatResponse {
  message?: {
    content?: string;
  };
  error?: string;
}

function baseUrl(): string {
  return (process.env.OLLAMA_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/$/, "");
}

function modelName(): string {
  return process.env.OLLAMA_MODEL?.trim() || DEFAULT_MODEL;
}

function toOllamaMessages(
  history: ChatMessage[],
  latestUserMessage: string,
): OllamaChatMessage[] {
  const messages: OllamaChatMessage[] = [
    { role: "system", content: SYSTEM_INSTRUCTION },
  ];

  for (const message of history) {
    messages.push({
      role: message.role === "assistant" ? "assistant" : "user",
      content: message.content,
    });
  }

  messages.push({ role: "user", content: latestUserMessage });
  return messages;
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

export async function generateOllamaChatReply(
  history: ChatMessage[],
  latestUserMessage: string,
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl()}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modelName(),
        messages: toOllamaMessages(history, latestUserMessage),
        stream: false,
        think: false,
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

    const text = stripThinking(data.message?.content ?? "");
    if (!text) {
      throw new LlmResponseError("Ollama returned an empty response.");
    }

    return text;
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
