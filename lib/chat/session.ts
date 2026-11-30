import { clipHistory, type ChatMessage } from "@/lib/chat/repository";
import { getChat, saveChat } from "@/lib/chat/history";
import type { ChatReply, ChatStep } from "@/lib/tools/types";

/** A turn as the page shows it: assistant turns also carry the steps panel. */
export interface DisplayMessage extends ChatMessage {
  steps?: ChatStep[];
}

export type SendFn = (message: string, history: DisplayMessage[]) => Promise<ChatReply>;

/** Ask the server for the advisor's reply to `message`, given the turns before it. */
export async function requestReply(message: string, history: DisplayMessage[]): Promise<ChatReply> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      // Steps stay in the browser; the model only needs the text.
      messages: clipHistory(history).map(({ role, content }) => ({ role, content })),
    }),
  });

  const data = (await response.json().catch(() => ({}))) as Partial<ChatReply> & { error?: string };
  if (!response.ok || typeof data.answer !== "string") {
    throw new Error(data.error || "Chat is temporarily unavailable.");
  }
  return { answer: data.answer, steps: Array.isArray(data.steps) ? data.steps : [] };
}

// Chats the home page just created: the chat page sends their first question once.
const autoSend = new Set<string>();
// One request per chat at a time, so React Strict Mode's double effect can't send twice.
const inFlight = new Map<string, Promise<DisplayMessage[]>>();
// The last failure per chat, shown with a "Try again" button.
const failures = new Map<string, string>();
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

/** For useSyncExternalStore: call `listener` when a reply starts, finishes or fails. */
export function subscribeReplies(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isReplying(chatId: string | null): boolean {
  return !!chatId && inFlight.has(chatId);
}

export function replyError(chatId: string | null): string | null {
  return (chatId && failures.get(chatId)) || null;
}

export function markAutoSend(chatId: string): void {
  autoSend.add(chatId);
}

/** True once for a chat marked by markAutoSend, then false. */
export function takeAutoSend(chatId: string): boolean {
  return autoSend.delete(chatId);
}

/**
 * Get a reply to the last (user) message of a chat and save it. Never rejects: a failure is
 * recorded for replyError() and the messages come back unchanged.
 */
export function replyTo(
  chatId: string,
  messages: DisplayMessage[],
  send: SendFn = requestReply,
): Promise<DisplayMessage[]> {
  const running = inFlight.get(chatId);
  if (running) return running;

  const last = messages[messages.length - 1];
  if (!last || last.role !== "user") return Promise.resolve(messages);

  const promise = send(last.content, messages.slice(0, -1))
    .then((reply) => {
      const next: DisplayMessage[] = [
        ...messages,
        { role: "assistant", content: reply.answer, steps: reply.steps },
      ];
      // The student may have deleted the chat while waiting: don't bring it back.
      if (getChat(chatId)) saveChat(chatId, next);
      return next;
    })
    .catch((err: unknown) => {
      failures.set(chatId, err instanceof Error ? err.message : "Chat is temporarily unavailable.");
      return messages;
    })
    .finally(() => {
      inFlight.delete(chatId);
      notify();
    });

  failures.delete(chatId);
  inFlight.set(chatId, promise);
  notify();
  return promise;
}
