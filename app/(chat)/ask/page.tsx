"use client";

import Link from "next/link";
import { FormEvent, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

import { ArrowUp } from "@/app/icons";
import { NO_CHATS, chatsSnapshot, newChatId, saveChat, subscribeChats } from "@/lib/chat/history";
import { markAutoSend } from "@/lib/chat/session";
import { PageLink } from "@/app/page-link";

/** Questions the current tools can answer well, shown as one-tap starters. */
const STARTER_PROMPTS = [
  "Which sections of 01:198:211 are open?",
  "What can I take after 01:198:112?",
  "What are the prerequisites for Linear Algebra?",
  "What does the Computer Science major require?",
  "Which requirements does 01:640:250 count toward?",
];

export default function Home() {
  const router = useRouter();
  const [input, setInput] = useState("");
  // Saved chats live in localStorage; the server render sees none.
  const recent = useSyncExternalStore(subscribeChats, chatsSnapshot, () => NO_CHATS).slice(0, 4);

  function start(question: string) {
    const clean = question.trim();
    if (!clean) return;
    const id = newChatId();
    saveChat(id, [{ role: "user", content: clean }]);
    markAutoSend(id);
    router.push(`/chat?id=${id}`);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    start(input);
  }

  return (
    <main className="site-shell">
      <PageLink href="/" className="plan-link">
        ← Back to Plan
      </PageLink>
      <section className="hero" id="top">
        <h1>Hello, <span>Rutgers</span></h1>
        <p className="tagline">Whatever you need for your degree, start here.</p>

        <div className="visual">
          <form className="prompt" onSubmit={submit}>
            <input
              aria-label="Ask RU Advisor"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Try ‘What should I take next semester?’"
              enterKeyHint="send"
            />
            <button
              type="submit"
              className="send-button"
              aria-label="Ask RU Advisor"
              disabled={!input.trim()}
            >
              <ArrowUp />
            </button>
          </form>
        </div>

        <div className="starters" aria-label="Example questions">
          {STARTER_PROMPTS.map((prompt) => (
            <button key={prompt} type="button" className="starter" onClick={() => start(prompt)}>
              {prompt}
            </button>
          ))}
        </div>

        {recent.length > 0 && (
          <nav className="recent-chats" aria-label="Recent chats">
            <h2>Pick up where you left off</h2>
            <ul>
              {recent.map((chat) => (
                <li key={chat.id}>
                  <Link href={`/chat?id=${chat.id}`}>{chat.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </section>
    </main>
  );
}
