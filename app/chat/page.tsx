"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { AssistantAnswer } from "@/app/chat/AssistantAnswer";
import { clipHistory } from "@/lib/chat/repository";
import {
  type DisplayMessage,
  clearSession,
  ensureFirstTurn,
  getMessages,
  getPendingUserMessage,
  setMessages,
} from "@/lib/chat/session";
import type { ChatReply } from "@/lib/tools/types";

function ArrowUp() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" />
    </svg>
  );
}

async function requestReply(
  message: string,
  history: DisplayMessage[],
): Promise<ChatReply> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      // Steps stay in the browser; the model only needs the text.
      messages: clipHistory(history).map(({ role, content }) => ({ role, content })),
    }),
  });

  const data = (await response.json()) as Partial<ChatReply> & {
    error?: string;
  };

  if (!response.ok || typeof data.answer !== "string") {
    throw new Error(data.error || "Chat is temporarily unavailable.");
  }

  return { answer: data.answer, steps: Array.isArray(data.steps) ? data.steps : [] };
}

export default function ChatPage() {
  const router = useRouter();
  const [messages, setLocalMessages] = useState<DisplayMessage[]>([]);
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
      const reply = await requestReply(clean, history);
      const next: DisplayMessage[] = [
        ...history,
        { role: "user", content: clean },
        { role: "assistant", content: reply.answer, steps: reply.steps },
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
              {messages.map((entry, index) =>
                entry.role === "user" ? (
                  <p key={`user-${index}`} className="chat-user-line">
                    {entry.content}
                  </p>
                ) : (
                  <AssistantAnswer
                    key={`assistant-${index}`}
                    content={entry.content}
                    steps={entry.steps}
                    stepsOpen={index === messages.length - 1}
                  />
                ),
              )}
              {pending && <p className="chat-assistant-line">Checking sources…</p>}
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
