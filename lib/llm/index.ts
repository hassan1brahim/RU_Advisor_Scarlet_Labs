import "server-only";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError } from "@/lib/llm/errors";
import { generateDeepSeekChatReply } from "@/lib/llm/deepseek";
import { generateGeminiChatReply } from "@/lib/llm/gemini";
import { generateOllamaChatReply } from "@/lib/llm/ollama";
import { findStoredCourseCodes } from "@/lib/soc/repository";
import { defaultTerm, termLabel } from "@/lib/soc/term";
import { checkCourseCodes } from "@/lib/tools/courseCheck";
import { ToolRun, formatSources } from "@/lib/tools/registry";
import type { ChatReply } from "@/lib/tools/types";

export { LlmConfigError, LlmResponseError } from "@/lib/llm/errors";

type LlmProvider = "ollama" | "gemini" | "deepseek";

function provider(): LlmProvider {
  const raw = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (!raw || raw === "ollama") {
    return "ollama";
  }
  if (raw === "gemini" || raw === "deepseek") {
    return raw;
  }
  throw new LlmConfigError(
    `Unsupported LLM_PROVIDER "${raw}". Use "ollama", "gemini" or "deepseek".`,
  );
}

export async function generateChatReply(
  history: ChatMessage[],
  latestUserMessage: string,
): Promise<ChatReply> {
  const run = new ToolRun();
  const generate = {
    ollama: generateOllamaChatReply,
    gemini: generateGeminiChatReply,
    deepseek: generateDeepSeekChatReply,
  }[provider()];
  const text = await generate(history, latestUserMessage, run);

  // Check codes in the model's own words, before code-added sources are appended.
  const term = run.lastTerm ?? defaultTerm();
  const check = await checkCourseCodes(
    text,
    term,
    termLabel(term),
    findStoredCourseCodes,
    run.seenCodes,
  );
  const steps = check.step ? [...run.steps, check.step] : run.steps;

  return {
    answer: text + check.note + formatSources([...run.sources.values()]),
    steps,
  };
}
