import "server-only";

import { GoogleGenAI, type Content } from "@google/genai";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError } from "@/lib/llm/errors";
import { parseArgs, runToolLoop, type ChatBackend, type ModelTurn } from "@/lib/llm/loop";
import { systemInstruction } from "@/lib/llm/prompt";
import { toolDeclarations, type ToolRun } from "@/lib/tools/registry";

const DEFAULT_MODEL = "gemini-flash-latest";

function apiKey(): string {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) throw new LlmConfigError("GEMINI_API_KEY is not configured.");
  return key;
}

function modelName(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

export async function generateGeminiChatReply(
  history: ChatMessage[],
  latestUserMessage: string,
  run: ToolRun,
): Promise<string> {
  const ai = new GoogleGenAI({ vertexai: false, apiKey: apiKey() });
  const declarations = toolDeclarations();
  const system = systemInstruction(declarations.some((d) => d.name === "web_search"));
  const tools = [
    {
      functionDeclarations: declarations.map((d) => ({
        name: d.name,
        description: d.description,
        parametersJsonSchema: d.parameters,
      })),
    },
  ];
  const contents: Content[] = [
    ...history.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    { role: "user", parts: [{ text: latestUserMessage }] },
  ];
  let modelContent: Content | undefined;

  const backend: ChatBackend = {
    name: "Gemini",
    async send(allowTools): Promise<ModelTurn> {
      const response = await ai.models.generateContent({
        model: modelName(),
        contents,
        config: { systemInstruction: system, ...(allowTools && { tools }) },
      });
      modelContent = response.candidates?.[0]?.content;
      const calls = (response.functionCalls ?? []).map((c) => ({ id: c.id, name: c.name ?? "unknown", args: parseArgs(c.args) }));
      // `text` warns when the reply holds function calls, so read it only for a text answer.
      return { text: calls.length ? "" : (response.text ?? ""), calls };
    },
    addToolResults(turn, outputs) {
      if (modelContent) contents.push(modelContent);
      contents.push({
        role: "user",
        parts: turn.calls.map((call, i) => ({
          functionResponse: { id: call.id, name: call.name, response: { output: outputs[i] } },
        })),
      });
    },
    addUserMessage(text) {
      contents.push({ role: "user", parts: [{ text }] });
    },
  };

  return runToolLoop(backend, run);
}
