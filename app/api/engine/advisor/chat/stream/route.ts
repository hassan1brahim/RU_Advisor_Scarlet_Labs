import "server-only";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { MAX_MESSAGE_LENGTH, normalizeHistory, type ChatMessage } from "@/lib/chat/repository";
import { GUEST_COOKIE } from "@/lib/engine/guest";
import { studentContext } from "@/lib/engine/studentContext";
import { takeChatSlot, visitorKey } from "@/lib/guard/rateLimit";
import { LlmConfigError, LlmResponseError, generateChatReply } from "@/lib/llm";

// The Plan page's "Ask RU Advisor" panel: RU Advisor's own agent, answered in the panel's event format.
function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(request: Request) {
  const slot = takeChatSlot(visitorKey(request));
  if (!slot.ok) {
    return NextResponse.json({ message: "Too many questions in a short time. Please wait a few minutes." }, { status: 429 });
  }

  const body = (await request.json().catch(() => ({}))) as { message?: unknown; history?: unknown };
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > MAX_MESSAGE_LENGTH) {
    return NextResponse.json({ message: "Type a question first." }, { status: 400 });
  }
  let history: ChatMessage[];
  try {
    history = normalizeHistory(body.history);
  } catch {
    history = [];
  }

  const token = (await cookies()).get(GUEST_COOKIE)?.value;
  const context = token ? await studentContext(token) : "";
  const prompt = context ? `${context}\n\nQuestion: ${message}` : message;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(new TextEncoder().encode(sse(event, data)));
      try {
        const reply = await generateChatReply(history, prompt);
        for (const step of reply.steps) {
          send("step", { kind: "tool_call", name: step.tool, args: {} });
          send("step", { kind: "tool_result", name: step.tool, result: { label: step.label, detail: step.detail } });
        }
        send("done", { status: "done", content: reply.answer, steps: [] });
      } catch (error: unknown) {
        const detail =
          error instanceof LlmConfigError || error instanceof LlmResponseError
            ? error.message
            : "The advisor is unavailable right now.";
        send("error", { message: detail });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store" },
  });
}
