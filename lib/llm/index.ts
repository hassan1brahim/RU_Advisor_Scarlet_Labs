import "server-only";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError } from "@/lib/llm/errors";
import { generateGeminiChatReply } from "@/lib/llm/gemini";
import { generateOllamaChatReply } from "@/lib/llm/ollama";

export { LlmConfigError, LlmResponseError } from "@/lib/llm/errors";

type LlmProvider = "ollama" | "gemini";

function provider(): LlmProvider {
  const raw = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (!raw || raw === "ollama") {
    return "ollama";
  }
  if (raw === "gemini") {
    return "gemini";
  }
  throw new LlmConfigError(
    `Unsupported LLM_PROVIDER "${raw}". Use "ollama" or "gemini".`,
  );
}

export async function generateChatReply(
  history: ChatMessage[],
  latestUserMessage: string,
): Promise<string> {
  switch (provider()) {
    case "ollama":
      return generateOllamaChatReply(history, latestUserMessage);
    case "gemini":
      return generateGeminiChatReply(history, latestUserMessage);
  }
}
