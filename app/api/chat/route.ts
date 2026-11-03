import { NextResponse } from "next/server";

import {
  MAX_MESSAGE_LENGTH,
  normalizeHistory,
} from "@/lib/chat/repository";
import {
  GeminiConfigError,
  GeminiResponseError,
  generateChatReply,
} from "@/lib/llm/gemini";

interface ChatRequestBody {
  message?: unknown;
  messages?: unknown;
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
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
    const answer = await generateChatReply(history, message);
    return NextResponse.json({ answer });
  } catch (error: unknown) {
    if (error instanceof GeminiConfigError) {
      return jsonError(error.message, 503);
    }

    if (error instanceof GeminiResponseError) {
      console.error("Gemini returned no usable text", error);
      return jsonError("The language model returned an empty response.", 502);
    }

    console.error("Chat request failed", error);
    return jsonError("Chat is temporarily unavailable.", 500);
  }
}
