import "server-only";

import { GoogleGenAI, type Content, type Part } from "@google/genai";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError, LlmResponseError } from "@/lib/llm/errors";
import { systemInstruction } from "@/lib/llm/prompt";
import { toolDeclarations, type ToolRun } from "@/lib/tools/registry";

const DEFAULT_MODEL = "gemini-flash-latest";
const MAX_TOOL_ROUNDS = 4;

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
  run: ToolRun,
): Promise<string> {
  const ai = new GoogleGenAI({
    vertexai: false,
    apiKey: apiKey(),
  });

  const declarations = toolDeclarations();
  const system = systemInstruction(declarations.some((d) => d.name === "web_search"));
  const contents = toGeminiContents(history, latestUserMessage);

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    // On the last round tools are withheld so the model must answer in text.
    const allowTools = round < MAX_TOOL_ROUNDS;
    const response = await ai.models.generateContent({
      model: modelName(),
      contents,
      config: {
        systemInstruction: system,
        ...(allowTools && {
          tools: [
            {
              functionDeclarations: declarations.map((d) => ({
                name: d.name,
                description: d.description,
                parametersJsonSchema: d.parameters,
              })),
            },
          ],
        }),
      },
    });

    const calls = response.functionCalls;
    if (allowTools && calls && calls.length > 0) {
      const modelContent = response.candidates?.[0]?.content;
      if (modelContent) contents.push(modelContent);

      const parts: Part[] = [];
      for (const call of calls) {
        const name = call.name ?? "unknown";
        const output = await run.call(name, call.args ?? {});
        parts.push({ functionResponse: { id: call.id, name, response: { output } } });
      }
      contents.push({ role: "user", parts });
      continue;
    }

    const text = response.text?.trim();
    if (!text) {
      throw new LlmResponseError("Gemini returned an empty response.");
    }
    return text;
  }

  throw new LlmResponseError("Gemini did not produce an answer.");
}
