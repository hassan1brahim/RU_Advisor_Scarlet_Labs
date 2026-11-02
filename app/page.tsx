"use client";

import { FormEvent, useState } from "react";

function ArrowUp() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" />
    </svg>
  );
}

export default function Home() {
  const [input, setInput] = useState("");
  const [question, setQuestion] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const clean = input.trim();
    if (!clean) return;
    setQuestion(clean);
    setInput("");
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
            <button type="submit" className="send-button" aria-label="Ask RU Advisor" disabled={!input.trim()}><ArrowUp /></button>
          </form>

          {question && (
            <article className="answer-card">
              <button className="close-answer" onClick={() => setQuestion(null)} aria-label="Close answer">×</button>
              <span>RU Advisor</span>
              <h2>{question}</h2>
              <p>This demo is ready for the coordinator API. The final answer will use Rutgers degree requirements and Schedule of Classes data, then show the exact sources it relied on.</p>
              <div><b>Degree requirements</b><b>Schedule of Classes</b></div>
            </article>
          )}
        </div>

      </section>
    </main>
  );
}
