"use client";

import { FormEvent, useState } from "react";

type ChatRole = "user" | "assistant";

interface ChatMessage {
  role: ChatRole;
  content: string;
}

function ArrowUp() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" />
    </svg>
  );
}

export default function Home() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = input.trim();
    if (!clean || pending) return;

    setInput("");
    setQuestion(clean);
    setAnswer(null);
    setError(null);
    setPending(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          messages,
        }),
      });

      const data = (await response.json()) as {
        answer?: string;
        error?: string;
      };

      if (!response.ok || typeof data.answer !== "string") {
        throw new Error(data.error || "Chat is temporarily unavailable.");
      }

      setAnswer(data.answer);
      setMessages((prior) => [
        ...prior,
        { role: "user", content: clean },
        { role: "assistant", content: data.answer as string },
      ]);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Chat is temporarily unavailable.";
      setError(message);
    } finally {
      setPending(false);
    }
  }

  function clearConversation() {
    setMessages([]);
    setQuestion(null);
    setAnswer(null);
    setError(null);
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
              disabled={pending}
            />
            <button
              type="submit"
              className="send-button"
              aria-label="Ask RU Advisor"
              disabled={!input.trim() || pending}
            >
              <ArrowUp />
            </button>
          </form>

          {(question || error) && (
            <article className="answer-card">
              <button
                className="close-answer"
                onClick={clearConversation}
                aria-label="Close answer"
              >
                ×
              </button>
              <span>RU Advisor</span>
              {question && <h2>{question}</h2>}
              {pending && <p>Thinking…</p>}
              {!pending && answer && <p>{answer}</p>}
              {!pending && error && <p>{error}</p>}
            </article>
          )}
        </div>
      </section>
    </main>
  );
}
