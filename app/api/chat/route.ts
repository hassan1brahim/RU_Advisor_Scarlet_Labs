import { NextResponse } from "next/server";

import { takeChatSlot, visitorKey } from "@/lib/guard/rateLimit";
import {
  MAX_MESSAGE_LENGTH,
  normalizeHistory,
} from "@/lib/chat/repository";
import {
  LlmConfigError,
  LlmResponseError,
  generateChatReply,
} from "@/lib/llm";

interface ChatRequestBody {
  message?: unknown;
  messages?: unknown;
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const slot = takeChatSlot(visitorKey(request));
  if (!slot.ok) {
    const message =
      slot.reason === "global"
        ? "RU Advisor is at its question limit for now. Please try again in a few hours."
        : "Too many questions in a short time. Please wait a few minutes.";
    return NextResponse.json(
      { error: message },
      { status: 429, headers: { "Retry-After": String(slot.retryAfterSeconds) } },
    );
  }

  let body: ChatRequestBody;

  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return jsonError("Request body must be JSON.", 400);
  }

  if (typeof body.message !== "string") {
    return jsonError("message must be a string.", 400);
  }

  const message = body.message.trim();
  if (!message) {
    return jsonError("message must not be empty.", 400);
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return jsonError(
      `message must be at most ${MAX_MESSAGE_LENGTH} characters.`,
      400,
    );
  }

  let history;
  try {
    history = normalizeHistory(body.messages);
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : "Invalid messages.";
    return jsonError(detail, 400);
  }

  try {
    const reply = await generateChatReply(history, message);
    return NextResponse.json(reply);
  } catch (error: unknown) {
    if (error instanceof LlmConfigError) {
      return jsonError(error.message, 503);
    }

    if (error instanceof LlmResponseError) {
      console.error("LLM returned no usable text", error);
      return jsonError(error.message, 502);
    }

    console.error("Chat request failed", error);
    return jsonError("Chat is temporarily unavailable.", 500);
  }
}
