# RU Advisor — Scarlet Labs

RU Advisor is a source-grounded academic advising prototype for Rutgers students.

## Conversational chat (client-held context)

As a Rutgers student using RUAdvisor, you can send messages and ask context-dependent
follow-up questions without repeating yourself.

The Node.js/TypeScript backend invokes the chosen LLM provider and supports conversational
context through **client-managed chat history**. Instead of storing messages in a database,
the frontend maintains the conversation and includes previous user messages and assistant
responses with each new request.

The backend uses that history to generate context-aware replies without user authentication,
persistent server-side sessions, or database storage of conversations. PostgreSQL is not
required for chat history; it continues to support Rutgers structured data (for example
Schedule of Classes snapshots).

### Behavior

- **First message:** frontend sends `{ message }`; backend returns a nonempty `{ answer }`.
- **Follow-ups:** frontend sends `{ message, messages }` with prior turns; the LLM sees that history and can answer in context.
- **Independent conversations:** each request is processed only with the history in that
  request—no shared server session—so separate chats do not mix.
- **Context window:** at most the **most recent 40** prior turns are sent/used
  (`MAX_HISTORY_MESSAGES`). Longer threads keep working; older turns are dropped from the
  prompt, not from the on-screen transcript.
- **Validation / errors:** malformed bodies, invalid message shapes, oversize single messages,
  and LLM failures return appropriate HTTP errors without crashing or exposing credentials.

### Tasks covered

| Item | Description |
|---|---|
| T1-4 | `POST /api/chat` — validate input, return LLM response, handle provider failures |
| T1-5 | Accept/validate client conversation history; bound context length (last 40 turns) |
| LLM provider | Ollama (default, local) or Gemini; credentials stay server-side |
| Tests | `npm test` — history validation and mocked chat scenarios |

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Next.js. The home prompt (`/`) starts a chat and navigates to
`/chat`. Conversation history is kept in a **tab-only in-memory stash** (not Postgres, and not
`localStorage` / `sessionStorage`). Browser Back to home keeps that stash so Forward can restore
`/chat`; typing a new message on home clears the stash and starts a fresh session. Refresh or
closing the tab discards the conversation.

### LLM (local Ollama by default)

```bash
ollama pull hf.co/Qwen/Qwen3-4B-GGUF:Q4_K_M
```

Copy `.env.example` values into `.env` / `.env.local`. Set `LLM_PROVIDER=ollama` (default),
`OLLAMA_BASE_URL`, and `OLLAMA_MODEL`. **Restart `npm run dev` after changing env**—Next.js
reads env at process start. If the UI says `GEMINI_API_KEY is not configured`, the server is on
the Gemini path; set `LLM_PROVIDER=ollama`, restart, and keep Ollama running.

To use Gemini: `LLM_PROVIDER=gemini` and `GEMINI_API_KEY`. Cloud hosts cannot reach a laptop
Ollama instance—use Gemini (or hosted Ollama) in production.

```bash
npm test
```

### API

- `POST /api/chat` — body `{ "message": "...", "messages"?: [{ "role": "user"|"assistant", "content": "..." }] }`, response `{ "answer" }`. Prior turns come from the client; the server does not persist chat history. If more than 40 prior turns are supplied, only the last 40 are used.
- `GET /api/atlas/degrees?q=computer%20science`
- `GET /api/atlas/degrees/{id}`
- `GET /api/atlas/degrees/for-course?code=198:111`

Set `DATABASE_URL` when using Schedule of Classes import/query routes. AtlasRU and Gemini keys
stay server-side.

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d "{\"message\":\"What is RUAdvisor?\"}"
```

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d "{\"message\":\"Tell me more\",\"messages\":[{\"role\":\"user\",\"content\":\"What is RUAdvisor?\"},{\"role\":\"assistant\",\"content\":\"...\"}]}"
```

See `docs/atlasru-integration.md` for Degree Navigator routes.

## Scope notes

Hassan's Sprint 1 API items (AtlasRU / SOC foundations) remain in this checkout. Image uploads,
voice input, and frontend tool selectors are out of scope here. Tool orchestration and deeper
frontend integration build on this chat API.

For live sections, meeting times, and open/closed status, Schedule of Classes data must come from
Rutgers' SOC source rather than treating AtlasRU's term-agnostic catalog history as live schedule
data.
