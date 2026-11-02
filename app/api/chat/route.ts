import { NextResponse } from "next/server";

import {
  appendMessage,
  conversationExists,
  createConversation,
  isConversationId,
  listRecentMessages,
} from "@/lib/chat/repository";
import {
  GeminiConfigError,
  GeminiResponseError,
  generateChatReply,
} from "@/lib/llm/gemini";

interface ChatRequestBody {
  message?: unknown;
  conversationId?: unknown;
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

  if (message.length > 8000) {
    return jsonError("message must be at most 8000 characters.", 400);
  }

  let conversationId: string | undefined;
  if (body.conversationId !== undefined && body.conversationId !== null) {
    if (typeof body.conversationId !== "string" || !isConversationId(body.conversationId)) {
      return jsonError("conversationId must be a valid UUID.", 400);
    }
    conversationId = body.conversationId;
  }

  try {
    if (conversationId) {
      const exists = await conversationExists(conversationId);
      if (!exists) {
        return jsonError("conversationId was not found.", 404);
      }
    } else {
      conversationId = await createConversation();
    }

    const history = await listRecentMessages(conversationId);
    await appendMessage(conversationId, "user", message);

    const answer = await generateChatReply(history, message);
    await appendMessage(conversationId, "assistant", answer);

    return NextResponse.json({ conversationId, answer });
  } catch (error: unknown) {
    if (error instanceof GeminiConfigError) {
      return jsonError(error.message, 503);
    }

    if (error instanceof GeminiResponseError) {
      console.error("Gemini returned no usable text", error);
      return jsonError("The language model returned an empty response.", 502);
    }

    const messageText = error instanceof Error ? error.message : "";
    if (messageText.includes("DATABASE_URL is not configured")) {
      return jsonError("DATABASE_URL is not configured.", 503);
    }

    console.error("Chat request failed", error);
    return jsonError("Chat is temporarily unavailable.", 500);
  }
}
