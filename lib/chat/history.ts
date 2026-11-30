import type { DisplayMessage } from "@/lib/chat/session";

/** One saved conversation, kept in the browser's localStorage. */
export interface SavedChat {
  id: string;
  title: string;
  updatedAt: number;
  messages: DisplayMessage[];
}

export const STORAGE_KEY = "ru-advisor:chats:v1";
export const MAX_SAVED_CHATS = 30;
const TITLE_LENGTH = 60;

/** The part of the Storage API we use, so tests can pass a plain object. */
export type ChatStorage = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): ChatStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // Safari private mode and blocked storage throw on access.
  }
}

function isMessage(value: unknown): value is DisplayMessage {
  const m = value as DisplayMessage;
  return !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string";
}

function isChat(value: unknown): value is SavedChat {
  const c = value as SavedChat;
  return (
    !!c &&
    typeof c.id === "string" &&
    typeof c.title === "string" &&
    typeof c.updatedAt === "number" &&
    Array.isArray(c.messages) &&
    c.messages.every(isMessage)
  );
}

/** Saved chats, newest first. Bad or missing data reads as no chats. */
export function loadChats(storage: ChatStorage | null = browserStorage()): SavedChat[] {
  if (!storage) return [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isChat).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

// --- A tiny store so React components can subscribe to saved chats (useSyncExternalStore).
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedChats: SavedChat[] = [];
export const NO_CHATS: SavedChat[] = [];

/** The saved chats, as the same array until they change (React compares snapshots by identity). */
export function chatsSnapshot(): SavedChat[] {
  const storage = browserStorage();
  const raw = storage?.getItem(STORAGE_KEY) ?? null;
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedChats = loadChats(storage);
  }
  return cachedChats;
}

/** Call `listener` when chats change here or in another tab. */
export function subscribeChats(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function write(chats: SavedChat[], storage: ChatStorage | null): void {
  if (!storage) return;
  try {
    persist(chats, storage);
  } finally {
    listeners.forEach((listener) => listener());
  }
}

function persist(chats: SavedChat[], storage: ChatStorage): void {
  let kept = chats.slice(0, MAX_SAVED_CHATS);
  // If the browser is out of space, drop the oldest chats until it fits.
  for (;;) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(kept));
      return;
    } catch {
      if (kept.length === 0) return;
      kept = kept.slice(0, -1);
    }
  }
}

export function getChat(id: string, storage = browserStorage()): SavedChat | null {
  return loadChats(storage).find((chat) => chat.id === id) ?? null;
}

/** The first thing the student asked, cut to fit the sidebar. */
export function titleFor(messages: DisplayMessage[]): string {
  const first = messages.find((m) => m.role === "user")?.content.trim().replace(/\s+/g, " ") ?? "";
  if (!first) return "New chat";
  return first.length <= TITLE_LENGTH ? first : `${first.slice(0, TITLE_LENGTH - 1)}…`;
}

/** Save a chat's messages (creating it if new) and move it to the top. */
export function saveChat(
  id: string,
  messages: DisplayMessage[],
  storage = browserStorage(),
  now = Date.now(),
): SavedChat {
  const chat: SavedChat = { id, title: titleFor(messages), updatedAt: now, messages };
  write([chat, ...loadChats(storage).filter((c) => c.id !== id)], storage);
  return chat;
}

export function deleteChat(id: string, storage = browserStorage()): void {
  write(
    loadChats(storage).filter((c) => c.id !== id),
    storage,
  );
}

export function newChatId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
