import "server-only";

import type { ChatMessage } from "@/lib/chat/repository";
import { LlmConfigError } from "@/lib/llm/errors";
import { generateDeepSeekChatReply } from "@/lib/llm/deepseek";
import { generateGeminiChatReply } from "@/lib/llm/gemini";
import { generateOllamaChatReply } from "@/lib/llm/ollama";
import { defaultTerm } from "@/lib/soc/term";
import { ToolRun, formatSources } from "@/lib/tools/registry";
import type { ChatReply } from "@/lib/tools/types";
import { factCheck, retryInstruction, userMessagesOf, type FactsLookup } from "@/lib/truth/factCheck";
import { socFacts } from "@/lib/truth/socFacts";

export { LlmConfigError, LlmResponseError } from "@/lib/llm/errors";

type LlmProvider = "ollama" | "gemini" | "deepseek";
type Generate = (history: ChatMessage[], latest: string, run: ToolRun) => Promise<string>;

/** Tries the model gets to pass the truth layer before we stop calling it. */
export const MAX_ATTEMPTS = 3;

export const UNVERIFIED_ANSWER =
  "Sorry, I couldn't give you an answer I could verify against Rutgers data, so I'm not showing one. " +
  "Try asking again with a course code and term, or check WebReg and Degree Navigator directly.";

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

/**
 * Generates an answer, then fact-checks it (Schedule of Classes + Degree Navigator only).
 * A failed check is sent back to the model with the exact problems, up to MAX_ATTEMPTS tries.
 * Answers that used web search skip the check: that data has nothing to verify against.
 */
export async function answerWithTruthLayer(
  history: ChatMessage[],
  latestUserMessage: string,
  generate: Generate,
  lookup: FactsLookup,
  run = new ToolRun(),
): Promise<ChatReply> {
  const userMessages = userMessagesOf(history, latestUserMessage);
  let turns = history;
  let prompt = latestUserMessage;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const text = await generate(turns, prompt, run);
    const sources = formatSources([...run.sources.values()]);

    if (run.sources.size > 0) {
      run.steps.push({
        tool: "fact_check",
        label: "Fact check",
        status: "empty",
        detail: "Skipped: this answer uses web search, which can't be checked against Rutgers data.",
      });
      return { answer: text + sources, steps: run.steps };
    }

    const check = await factCheck({
      answer: text,
      userMessages,
      seenCodes: run.seenCodes,
      fallbackTerm: run.lastTerm ?? defaultTerm(),
      lookup,
    });
    run.steps.push({ ...check.step, label: `Fact check (try ${attempt} of ${MAX_ATTEMPTS})` });
    if (check.status !== "fail") return { answer: text + sources, steps: run.steps };

    // Next try sees its rejected draft and the reasons, as the latest turn.
    turns = [...turns, { role: "user", content: prompt }, { role: "assistant", content: text }];
    prompt = retryInstruction(check.problems);
  }

  return { answer: UNVERIFIED_ANSWER, steps: run.steps };
}

export async function generateChatReply(
  history: ChatMessage[],
  latestUserMessage: string,
): Promise<ChatReply> {
  const generate: Generate = {
    ollama: generateOllamaChatReply,
    gemini: generateGeminiChatReply,
    deepseek: generateDeepSeekChatReply,
  }[provider()];
  if (!process.env.DATABASE_URL) {
    // No course database: nothing to check against, so answer once without the layer.
    const run = new ToolRun();
    const text = await generate(history, latestUserMessage, run);
    run.steps.push({ tool: "fact_check", label: "Fact check", status: "empty", detail: "Skipped: no course database configured." });
    return { answer: text + formatSources([...run.sources.values()]), steps: run.steps };
  }
  return answerWithTruthLayer(history, latestUserMessage, generate, socFacts);
}
