import type { ChatMessage } from "@/lib/chat/repository";

let messages: ChatMessage[] = [];
let pendingUserMessage: string | null = null;
let firstTurnPromise: Promise<ChatMessage[]> | null = null;

/** Copy of the current tab-only conversation turns. */
export function getMessages(): ChatMessage[] {
  return messages.slice();
}

export function setMessages(next: ChatMessage[]): void {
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
  send: (message: string) => Promise<string>,
): Promise<ChatMessage[]> | null {
  if (!pendingUserMessage) {
    return null;
  }

  if (firstTurnPromise) {
    return firstTurnPromise;
  }

  const message = pendingUserMessage;

  firstTurnPromise = send(message)
    .then((answer) => {
      const next: ChatMessage[] = [
        { role: "user", content: message },
        { role: "assistant", content: answer },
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
