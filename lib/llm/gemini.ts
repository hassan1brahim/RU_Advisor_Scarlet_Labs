import "server-only";

import { GoogleGenAI, type Content } from "@google/genai";

import type { ChatMessage } from "@/lib/chat/repository";

const DEFAULT_MODEL = "gemini-flash-latest";

const SYSTEM_INSTRUCTION = [
  "You are RUAdvisor, an academic advising assistant for Rutgers University students.",
  "Answer clearly and helpfully about Rutgers academics when you can.",
  "Do not invent specific course schedules, section availability, degree requirements, or official policy details.",
  "If you lack verified Rutgers data for a factual question, say what you do not know and suggest checking official Rutgers sources.",
  "Tool-backed lookups for Schedule of Classes and Degree Navigator are not available in this chat path yet.",
].join(" ");

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}

export class GeminiResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiResponseError";
  }
}

function apiKey(): string {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) {
    throw new GeminiConfigError("GEMINI_API_KEY is not configured.");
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

export async function generateChatReply(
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
    throw new GeminiResponseError("Gemini returned an empty response.");
  }

  return text;
}
