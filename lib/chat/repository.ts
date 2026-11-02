import "server-only";

import { database } from "@/lib/db";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isConversationId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export async function createConversation(): Promise<string> {
  const result = await database().query<{ id: string }>(
    `INSERT INTO conversations DEFAULT VALUES RETURNING id::text AS id`,
  );
  return result.rows[0].id;
}

export async function conversationExists(conversationId: string): Promise<boolean> {
  const result = await database().query<{ exists: boolean }>(
    `SELECT EXISTS(SELECT 1 FROM conversations WHERE id = $1::uuid) AS exists`,
    [conversationId],
  );
  return result.rows[0].exists;
}

export async function listRecentMessages(
  conversationId: string,
  limit = 40,
): Promise<ChatMessage[]> {
  const result = await database().query<ChatMessage>(
    `
      SELECT role, content
      FROM (
        SELECT id, role, content, created_at
        FROM messages
        WHERE conversation_id = $1::uuid
        ORDER BY created_at DESC, id DESC
        LIMIT $2
      ) AS recent
      ORDER BY created_at ASC, id ASC
    `,
    [conversationId, limit],
  );
  return result.rows;
}

export async function appendMessage(
  conversationId: string,
  role: ChatRole,
  content: string,
): Promise<void> {
  await database().query(
    `
      WITH inserted AS (
        INSERT INTO messages (conversation_id, role, content)
        VALUES ($1::uuid, $2, $3)
        RETURNING conversation_id
      )
      UPDATE conversations
      SET updated_at = NOW()
      WHERE id = (SELECT conversation_id FROM inserted)
    `,
    [conversationId, role, content],
  );
}
