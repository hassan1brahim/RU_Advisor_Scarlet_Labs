"use client";

import Link from "next/link";
import { FormEvent, Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { AssistantAnswer } from "./AssistantAnswer";
import { ArrowUp } from "@/app/icons";
import { NO_CHATS, chatsSnapshot, deleteChat, saveChat, subscribeChats } from "@/lib/chat/history";
import { PageLink } from "@/app/page-link";
import {
  type DisplayMessage,
  isReplying,
  replyError,
  replyTo,
  subscribeReplies,
  takeAutoSend,
} from "@/lib/chat/session";

const noop = () => () => {};

function ChatView() {
  const router = useRouter();
  const id = useSearchParams().get("id");

  // Chats are in localStorage and replies are tracked in lib/chat/session: read both as stores.
  const chats = useSyncExternalStore(subscribeChats, chatsSnapshot, () => NO_CHATS);
  const pending = useSyncExternalStore(subscribeReplies, () => isReplying(id), () => false);
  const error = useSyncExternalStore(subscribeReplies, () => replyError(id), () => null);
  // False during the server render and hydration, when localStorage can't be read yet.
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);

  const [input, setInput] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const chat = chats.find((c) => c.id === id);
  const messages = chat?.messages ?? [];

  // No such chat (just deleted, or an old link): open the newest one, or go home.
  useEffect(() => {
    if (inBrowser && !chat) router.replace(chats[0] ? `/chat?id=${chats[0].id}` : "/");
  }, [inBrowser, chat, chats, router]);

  // The home page just made this chat: send its first question once.
  useEffect(() => {
    if (chat && takeAutoSend(chat.id)) void replyTo(chat.id, chat.messages);
  }, [chat]);

  // Keep the newest message in view.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pending]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const clean = input.trim();
    if (!id || !clean || pending) return;

    // Save the question first so it shows right away; the reply follows.
    const next: DisplayMessage[] = [...messages, { role: "user", content: clean }];
    saveChat(id, next);
    setInput("");
    void replyTo(id, next);
  }

  if (!chat) return null;

  const title = chat.title;
  const unanswered = messages[messages.length - 1]?.role === "user";

  return (
    <div className={`chat-app${listOpen ? " list-open" : ""}`}>
      <aside className="chat-sidebar" aria-label="Saved chats">
        <PageLink href="/" className="chat-brand">
          RU Advisor
        </PageLink>
        <PageLink href="/" className="sidebar-plan-link">
          ← Plan
        </PageLink>
        <Link href="/ask" className="new-chat">
          + New chat
        </Link>
        <ul className="chat-list">
          {chats.map((saved) => (
            <li key={saved.id} className={saved.id === id ? "active" : undefined}>
              <Link
                href={`/chat?id=${saved.id}`}
                onClick={() => setListOpen(false)}
                aria-current={saved.id === id ? "page" : undefined}>
                {saved.title}
              </Link>
              <button type="button" aria-label={`Delete chat: ${saved.title}`} onClick={() => deleteChat(saved.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
        <p className="sidebar-note">Chats are saved in this browser only.</p>
      </aside>
      {listOpen && (
        <button type="button" className="sidebar-scrim" aria-label="Close saved chats" onClick={() => setListOpen(false)} />
      )}

      <section className="chat-main">
        <header className="chat-header">
          <button
            type="button"
            className="list-button"
            aria-label="Show saved chats"
            aria-expanded={listOpen}
            onClick={() => setListOpen(true)}
          >
            <span />
          </button>
          <h1 className="chat-title">{title}</h1>
          <PageLink href="/" className="header-plan-link">
            Plan
          </PageLink>
          <Link href="/ask" className="header-new-chat" aria-label="New chat">
            +
          </Link>
        </header>

        <div className="chat-scroll">
          <div className="chat-column" aria-live="polite">
            {messages.map((entry, index) =>
              entry.role === "user" ? (
                <div key={index} className="bubble-row from-user">
                  <p className="bubble user-bubble">{entry.content}</p>
                </div>
              ) : (
                <div key={index} className="bubble-row from-advisor">
                  <span className="avatar" aria-hidden="true">
                    RU
                  </span>
                  <AssistantAnswer
                    content={entry.content}
                    steps={entry.steps}
                    stepsOpen={index === messages.length - 1}
                  />
                </div>
              ),
            )}

            {pending && (
              <div className="bubble-row from-advisor">
                <span className="avatar" aria-hidden="true">
                  RU
                </span>
                <p className="bubble assistant-bubble typing">Checking sources…</p>
              </div>
            )}

            {!pending && unanswered && (
              <p className="chat-error" role="alert">
                {error ?? "This question hasn't been answered yet."}{" "}
                <button type="button" onClick={() => void replyTo(chat.id, messages)}>
                  Try again
                </button>
              </p>
            )}
            <div ref={endRef} />
          </div>
        </div>

        <form className="composer" onSubmit={submit}>
          <input
            aria-label="Ask a follow-up"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask a follow-up"
            enterKeyHint="send"
          />
          <button type="submit" className="send-button" aria-label="Send" disabled={!input.trim() || pending}>
            <ArrowUp />
          </button>
        </form>
      </section>
    </div>
  );
}

export default function ChatPage() {
  // useSearchParams needs a Suspense boundary in the app router.
  return (
    <Suspense fallback={null}>
      <ChatView />
    </Suspense>
  );
}
