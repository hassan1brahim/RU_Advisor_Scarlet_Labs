// Shared by the server (tool loop) and the browser (steps panel), so no server-only import.

export type StepStatus = "ok" | "empty" | "warning" | "error";

/** One thing the advisor checked while answering, shown in the steps panel. */
export interface ChatStep {
  tool: string;
  label: string;
  status: StepStatus;
  detail: string;
}

export interface ChatReply {
  answer: string;
  steps: ChatStep[];
}
