import { describe, expect, it, vi } from "vitest";

import {
  type ChatStorage,
  MAX_SAVED_CHATS,
  STORAGE_KEY,
  deleteChat,
  getChat,
  loadChats,
  saveChat,
  titleFor,
} from "./history";
import { isReplying, replyError, replyTo } from "./session";

function memoryStorage(initial?: string): ChatStorage & { data: Map<string, string> } {
  const data = new Map<string, string>(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

const ask = (content: string) => [{ role: "user" as const, content }];

describe("saved chats", () => {
  it("keeps several chats, newest first", () => {
    const storage = memoryStorage();
    saveChat("a", ask("first"), storage, 1);
    saveChat("b", ask("second"), storage, 2);
    expect(loadChats(storage).map((c) => c.id)).toEqual(["b", "a"]);

    saveChat("a", [...ask("first"), { role: "assistant", content: "hi" }], storage, 3);
    expect(loadChats(storage).map((c) => c.id)).toEqual(["a", "b"]);
    expect(getChat("a", storage)?.messages).toHaveLength(2);
  });

  it("deletes one chat, including the last one", () => {
    const storage = memoryStorage();
    saveChat("a", ask("first"), storage, 1);
    saveChat("b", ask("second"), storage, 2);
    deleteChat("b", storage);
    expect(loadChats(storage).map((c) => c.id)).toEqual(["a"]);
    deleteChat("a", storage);
    expect(loadChats(storage)).toEqual([]);
  });

  it("caps how many chats it keeps", () => {
    const storage = memoryStorage();
    for (let i = 0; i < MAX_SAVED_CHATS + 5; i++) saveChat(`c${i}`, ask(`q${i}`), storage, i);
    const chats = loadChats(storage);
    expect(chats).toHaveLength(MAX_SAVED_CHATS);
    expect(chats[0].id).toBe(`c${MAX_SAVED_CHATS + 4}`);
  });

  it("drops the oldest chats when the browser is out of space", () => {
    const storage = memoryStorage();
    saveChat("old", ask("old"), storage, 1);
    const setItem = vi.fn((key: string, value: string) => {
      if (JSON.parse(value).length > 1) throw new Error("QuotaExceededError");
      storage.data.set(key, value);
    });
    saveChat("new", ask("new"), { getItem: storage.getItem, setItem }, 2);
    expect(loadChats(storage).map((c) => c.id)).toEqual(["new"]);
  });

  it("reads corrupt or foreign data as no chats", () => {
    expect(loadChats(memoryStorage("not json"))).toEqual([]);
    expect(loadChats(memoryStorage('{"a":1}'))).toEqual([]);
    expect(loadChats(memoryStorage('[{"id":"x"}]'))).toEqual([]);
    expect(loadChats(null)).toEqual([]);
  });

  it("titles a chat with its first question, cut to fit", () => {
    expect(titleFor(ask("  Which   sections are open? "))).toBe("Which sections are open?");
    expect(titleFor(ask("x".repeat(100)))).toHaveLength(60);
    expect(titleFor([])).toBe("New chat");
  });
});

describe("replyTo", () => {
  it("sends one request per chat even when called twice", async () => {
    const send = vi.fn(async () => ({ answer: "Section 01 is open.", steps: [] }));
    const messages = ask("Which sections are open?");
    const [a, b] = await Promise.all([replyTo("x", messages, send), replyTo("x", messages, send)]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith("Which sections are open?", []);
    expect(a).toBe(b);
    expect(a.at(-1)).toMatchObject({ role: "assistant", content: "Section 01 is open." });
  });

  it("does nothing when the last message is already answered", async () => {
    const send = vi.fn();
    const messages = [...ask("hi"), { role: "assistant" as const, content: "hello" }];
    expect(await replyTo("y", messages, send)).toBe(messages);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("replyTo failures", () => {
  it("records the error instead of rejecting, and clears it on the next try", async () => {
    const messages = ask("hi");
    const failed = await replyTo("z", messages, async () => {
      throw new Error("DeepSeek timed out.");
    });
    expect(failed).toBe(messages);
    expect(replyError("z")).toBe("DeepSeek timed out.");

    const retry = replyTo("z", messages, async () => ({ answer: "hello", steps: [] }));
    expect(isReplying("z")).toBe(true);
    expect(replyError("z")).toBeNull();
    await retry;
    expect(isReplying("z")).toBe(false);
  });
});
