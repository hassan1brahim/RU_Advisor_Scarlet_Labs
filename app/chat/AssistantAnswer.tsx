import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import type { ChatStep } from "@/lib/tools/types";

const STATUS_MARK: Record<ChatStep["status"], string> = {
  ok: "✓",
  empty: "–",
  warning: "!",
  error: "×",
};

function StepsPanel({ steps, open }: { steps: ChatStep[]; open: boolean }) {
  if (steps.length === 0) return null;
  const problems = steps.filter((s) => s.status === "warning" || s.status === "error").length;

  return (
    <details className="steps-panel" open={open}>
      <summary>
        {steps.length} {steps.length === 1 ? "step" : "steps"}
        {problems > 0 && <span className="steps-flag"> · {problems} to review</span>}
      </summary>
      <ol>
        {steps.map((step, index) => (
          <li key={index} className={`step step-${step.status}`}>
            <span className="step-mark" aria-label={step.status}>
              {STATUS_MARK[step.status]}
            </span>
            <span className="step-body">
              <span className="step-label">{step.label}</span>
              <span className="step-detail">{step.detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}

/** An assistant turn: the steps it took, then its Markdown answer (raw HTML is never rendered). */
export function AssistantAnswer({
  content,
  steps,
  stepsOpen,
}: {
  content: string;
  steps?: ChatStep[];
  stepsOpen: boolean;
}) {
  return (
    <div className="bubble assistant-bubble">
      <StepsPanel steps={steps ?? []} open={stepsOpen} />
      <div className="markdown">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            a: ({ href, children }) => (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ),
            // Wide tables scroll sideways instead of stretching the bubble on phones.
            table: ({ children }) => (
              <div className="table-wrap">
                <table>{children}</table>
              </div>
            ),
          }}
        >
          {content}
        </ReactMarkdown>
      </div>
    </div>
  );
}
