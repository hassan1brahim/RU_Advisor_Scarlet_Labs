# RU Advisor — Scarlet Labs

RU Advisor is a source-grounded academic advising prototype for Rutgers students. The frontend
demonstrates the intended student experience: session-only academic context, inspectable sources,
sample planning questions, and clearly labeled assumptions.

## Run the frontend locally

```bash
npm install
npm run dev
```

Open the local URL printed by Next.js. The home prompt (`/`) starts a chat and navigates to
`/chat`. Conversation history is kept in a tab-only in-memory stash (not Postgres, and not
`localStorage` / `sessionStorage`). Browser Back to home keeps that stash so Forward can restore
`/chat`; typing a new message on home clears the stash and starts a fresh session. Refresh or
closing the tab discards the conversation.

## Hassan's Sprint 1 API scope

This checkout is intentionally limited to Hassan Ibrahim's three assigned Jira work items.

| Jira | Work item | Status in this checkout |
|---|---|---|
| T1-4 | Build a `POST` API for the chat bar | Implemented on branch `T1-4-branch-name` (`POST /api/chat`) |
| T1-8 | Call AtlasRU for Degree Navigator data | Degree search, degree lookup, and course-to-degree lookup implemented |
| T1-10 | Keyword tool over Degree Navigator and Schedule of Classes data | Degree Navigator foundation implemented; live Schedule of Classes integration pending |

## Current API surface

- `POST /api/chat` — body `{ "message": "...", "messages"?: [{ "role": "user"|"assistant", "content": "..." }] }`, response `{ "answer" }`. Prior turns are supplied by the client; the server does not persist chat history.
- `GET /api/atlas/degrees?q=computer%20science`
- `GET /api/atlas/degrees/{id}`
- `GET /api/atlas/degrees/for-course?code=198:111`

Set `GEMINI_API_KEY` in `.env.local` for chat. Set `DATABASE_URL` when using Schedule of Classes
import/query routes. The Gemini and AtlasRU keys stay server-side.

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d "{\"message\":\"What is RUAdvisor?\"}"
```

Follow-up turns send prior messages from the client (not from the database):

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d "{\"message\":\"Tell me more\",\"messages\":[{\"role\":\"user\",\"content\":\"What is RUAdvisor?\"},{\"role\":\"assistant\",\"content\":\"...\"}]}"
```

See `docs/atlasru-integration.md` for Degree Navigator routes.

## API scope boundary

The frontend uses `/` for the prompt and `/chat` for the active thread, with tab-only in-memory
history. Image uploads, voice input, and frontend tool selectors remain outside T1-4, T1-8, and
T1-10. The committed design document remains as team-level reference material.

For live sections, meeting times, and open/closed status, T1-10 must use Rutgers' Schedule of
Classes source rather than treating AtlasRU's term-agnostic catalog history as live schedule data.
