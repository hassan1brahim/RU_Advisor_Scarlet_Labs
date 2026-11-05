"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { clipHistory, type ChatMessage } from "@/lib/chat/repository";
import {
  clearSession,
  ensureFirstTurn,
  getMessages,
  getPendingUserMessage,
  setMessages,
} from "@/lib/chat/session";

function ArrowUp() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" />
    </svg>
  );
}

async function requestReply(
  message: string,
  history: ChatMessage[],
): Promise<string> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      messages: clipHistory(history),
    }),
  });

  const data = (await response.json()) as {
    answer?: string;
    error?: string;
  };

  if (!response.ok || typeof data.answer !== "string") {
    throw new Error(data.error || "Chat is temporarily unavailable.");
  }

  return data.answer;
}

export default function ChatPage() {
  const router = useRouter();
  const [messages, setLocalMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const existing = getMessages();
      const pendingMessage = getPendingUserMessage();

      if (!pendingMessage && existing.length === 0) {
        router.replace("/");
        return;
      }

      if (existing.length > 0) {
        setLocalMessages(existing);
        setReady(true);
      } else if (pendingMessage) {
        setLocalMessages([{ role: "user", content: pendingMessage }]);
        setReady(true);
      }

      const firstTurn = ensureFirstTurn((message) => requestReply(message, []));
      if (!firstTurn) {
        return;
      }

      setPending(true);
      setError(null);

      try {
        const next = await firstTurn;
        if (!cancelled) {
          setLocalMessages(next);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const messageText =
            err instanceof Error
              ? err.message
              : "Chat is temporarily unavailable.";
          setError(messageText);
        }
      } finally {
        if (!cancelled) {
          setPending(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = input.trim();
    if (!clean || pending) return;

    setInput("");
    setError(null);
    setPending(true);

    const history = messages;

    try {
      const answer = await requestReply(clean, history);
      const next: ChatMessage[] = [
        ...history,
        { role: "user", content: clean },
        { role: "assistant", content: answer },
      ];
      setMessages(next);
      setLocalMessages(next);
    } catch (err: unknown) {
      const messageText =
        err instanceof Error ? err.message : "Chat is temporarily unavailable.";
      setError(messageText);
    } finally {
      setPending(false);
    }
  }

  function discardAndGoHome() {
    clearSession();
    router.push("/");
  }

  if (!ready) {
    return null;
  }

  const latestUser = [...messages]
    .reverse()
    .find((entry) => entry.role === "user");

  return (
    <main className="site-shell">
      <section className="hero chat-hero" id="top">
        <div className="chat-top">
          <Link href="/" className="chat-home-link">
            RU Advisor
          </Link>
          <button
            type="button"
            className="close-answer chat-discard"
            onClick={discardAndGoHome}
            aria-label="Discard conversation and go home"
          >
            ×
          </button>
        </div>

        <div className="visual chat-visual">
          <article className="answer-card chat-thread">
            <span>RU Advisor</span>
            {latestUser && <h2>{latestUser.content}</h2>}

            <div className="chat-messages">
              {messages.map((entry, index) => (
                <p
                  key={`${entry.role}-${index}`}
                  className={
                    entry.role === "user"
                      ? "chat-user-line"
                      : "chat-assistant-line"
                  }
                >
                  {entry.content}
                </p>
              ))}
              {pending && <p className="chat-assistant-line">Thinking…</p>}
              {error && <p className="chat-error-line">{error}</p>}
            </div>
          </article>

          <form className="prompt" onSubmit={submit}>
            <input
              aria-label="Ask a follow-up"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask a follow-up"
              disabled={pending}
            />
            <button
              type="submit"
              className="send-button"
              aria-label="Ask a follow-up"
              disabled={!input.trim() || pending}
            >
              <ArrowUp />
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
