"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

import {
  clearSession,
  setPendingUserMessage,
} from "@/lib/chat/session";

function ArrowUp() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" />
    </svg>
  );
}

export default function Home() {
  const router = useRouter();
  const [input, setInput] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const clean = input.trim();
    if (!clean) return;

    clearSession();
    setPendingUserMessage(clean);
    setInput("");
    router.push("/chat");
  }

  return (
    <main className="site-shell">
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
      </section>
    </main>
  );
}
