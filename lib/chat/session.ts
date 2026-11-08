import type { ChatMessage } from "@/lib/chat/repository";
import type { ChatReply, ChatStep } from "@/lib/tools/types";

/** A turn as the page shows it: assistant turns also carry the steps panel. */
export interface DisplayMessage extends ChatMessage {
  steps?: ChatStep[];
}

let messages: DisplayMessage[] = [];
let pendingUserMessage: string | null = null;
let firstTurnPromise: Promise<DisplayMessage[]> | null = null;

/** Copy of the current tab-only conversation turns. */
export function getMessages(): DisplayMessage[] {
  return messages.slice();
}

export function setMessages(next: DisplayMessage[]): void {
  messages = next.slice();
}

export function clearSession(): void {
  messages = [];
  pendingUserMessage = null;
  firstTurnPromise = null;
}

export function getPendingUserMessage(): string | null {
  return pendingUserMessage;
}

export function setPendingUserMessage(message: string): void {
  pendingUserMessage = message.trim() || null;
  firstTurnPromise = null;
}

/**
 * Run the pending first user turn once per tab session.
 * Concurrent callers (React Strict Mode) share the same promise.
 */
export function ensureFirstTurn(
  send: (message: string) => Promise<ChatReply>,
): Promise<DisplayMessage[]> | null {
  if (!pendingUserMessage) {
    return null;
  }

  if (firstTurnPromise) {
    return firstTurnPromise;
  }

  const message = pendingUserMessage;

  firstTurnPromise = send(message)
    .then((reply) => {
      const next: DisplayMessage[] = [
        { role: "user", content: message },
        { role: "assistant", content: reply.answer, steps: reply.steps },
      ];
      messages = next;
      pendingUserMessage = null;
      return next;
    })
    .finally(() => {
      firstTurnPromise = null;
    });

  return firstTurnPromise;
}
