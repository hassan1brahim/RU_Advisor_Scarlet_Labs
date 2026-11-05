export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export const MAX_HISTORY_MESSAGES = 40;
export const MAX_MESSAGE_LENGTH = 8000;

function isChatRole(value: unknown): value is ChatRole {
  return value === "user" || value === "assistant";
}

/** Keep only the most recent turns for LLM context. */
export function clipHistory(
  messages: ChatMessage[],
  limit = MAX_HISTORY_MESSAGES,
): ChatMessage[] {
  if (messages.length <= limit) {
    return messages;
  }
  return messages.slice(messages.length - limit);
}

/** Validate client-supplied prior turns for LLM context. */
export function normalizeHistory(
  value: unknown,
  limit = MAX_HISTORY_MESSAGES,
): ChatMessage[] {
  if (value === undefined || value === null) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new Error("messages must be an array.");
  }

  const history: ChatMessage[] = [];

  for (const entry of value) {
    if (entry === null || typeof entry !== "object") {
      throw new Error("each messages entry must be an object.");
    }

    const role = (entry as { role?: unknown }).role;
    const content = (entry as { content?: unknown }).content;

    if (!isChatRole(role)) {
      throw new Error('each messages entry role must be "user" or "assistant".');
    }

    if (typeof content !== "string") {
      throw new Error("each messages entry content must be a string.");
    }

    const trimmed = content.trim();
    if (!trimmed) {
      continue;
    }

    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      throw new Error(
        `each messages entry content must be at most ${MAX_MESSAGE_LENGTH} characters.`,
      );
    }

    history.push({ role, content: trimmed });
  }

  return clipHistory(history, limit);
}
