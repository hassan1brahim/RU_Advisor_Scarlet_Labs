import "server-only";

import { GoogleGenAI, type Content } from "@google/genai";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError, LlmResponseError } from "@/lib/llm/errors";
import { SYSTEM_INSTRUCTION } from "@/lib/llm/prompt";

const DEFAULT_MODEL = "gemini-flash-latest";

function apiKey(): string {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) {
    throw new LlmConfigError("GEMINI_API_KEY is not configured.");
  }
  return key;
}

function modelName(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

function toGeminiContents(history: ChatMessage[], latestUserMessage: string): Content[] {
  const contents: Content[] = history.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));

  contents.push({
    role: "user",
    parts: [{ text: latestUserMessage }],
  });

  return contents;
}

export async function generateGeminiChatReply(
  history: ChatMessage[],
  latestUserMessage: string,
): Promise<string> {
  const ai = new GoogleGenAI({
    vertexai: false,
    apiKey: apiKey(),
  });

  const response = await ai.models.generateContent({
    model: modelName(),
    contents: toGeminiContents(history, latestUserMessage),
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new LlmResponseError("Gemini returned an empty response.");
  }

  return text;
}
