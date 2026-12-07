# RU Advisor · Scarlet Labs

RU Advisor is a source-grounded academic advising assistant for Rutgers students. It has two parts:

- **Plan** (`/`): paste your Degree Navigator audit and get a semester-by-semester plan with your degree requirements beside it, plus an "Ask RU Advisor" panel that knows your record.
- **Chat** (`/ask`, `/chat`): ask anything about Rutgers courses, sections, degrees and policies. Answers come from tools, not model memory, and are fact-checked before you see them.

RU Advisor was built by Scarlet Labs Team 1 in Rutgers CS's [Scarlet Labs](https://spec.cs.rutgers.edu/programs/scarlet-labs/) program. It is a student project, not an official Rutgers service: always confirm registration decisions with WebReg, Degree Navigator and your advisor.

**Presentation:** [Scarlet Labs showcase slides](https://docs.google.com/presentation/d/11oZPghV5RqEGfQn0B1r-NPXl5VGwj8FuxHzdOuSBSIs/edit?usp=sharing)

![Plan page: requirements progress beside semester columns built from a pasted Degree Navigator audit](docs/screenshots/plan-page.jpg)

![Chat home with starter questions](docs/screenshots/chat.jpg)

## Plan page

The Plan page is **[AtlasRU](https://atlasru.com)'s planning tool, open-sourced into this project**. AtlasRU is a Rutgers course planner and advisor built by team member [Hassan Ibrahim](https://github.com/hassan1brahim), used by Rutgers students since 2026. Its UI lives in `atlas/`, copied from AtlasRU with only the edges changed: API calls go to `/api/engine`, analytics are off, and the advisor is named RU Advisor.

1. Paste the whole Degree Navigator audit page. The parser reads completed, in-progress and transfer courses.
2. Pick a major and, optionally, a minor.
3. The page shows a requirements rail (progress per program and per requirement), semester columns with course cards, and the requirement each course fills.

There are no accounts. `/api/engine/*` forwards an allowlist of planner routes (transcript parse, completed courses, degree plan, graduation, courses) to [AtlasRU](https://atlasru.com)'s planning engine as a one-day guest student. The guest token sits in an httpOnly cookie, and the engine deletes the guest after a day. Anything off the allowlist returns 404.

"Ask RU Advisor" on the Plan page uses this project's own agent (`/api/engine/advisor/chat/stream`). Before answering, it reads the student's completed courses, declared programs, open requirements and planned courses from the engine, so a question like "What should I take next semester?" is answered against the real record.

## Chat

The agent is a single tool-calling loop (`lib/llm/`) over these tools (`lib/tools/registry.ts`):

| Tool | Source |
|---|---|
| `search_courses` | Rutgers Schedule of Classes snapshot in Postgres: sections, index numbers, open status, instructors, campus, meeting times |
| `search_degrees`, `get_degree`, `degrees_for_course` | Degree Navigator requirements through the [AtlasRU](https://atlasru.com) public API |
| `search_rutgers_sites`, `read_rutgers_page` | Public `*.rutgers.edu` pages only (every redirect is re-checked) |
| `web_search` | Tavily, filtered to Reddit, rutgers.edu or Rate My Professors. Results are treated as untrusted and always cited |

Guardrails:
- **Fact check** (`lib/truth/`): code, not a model, checks every course code, term offering, credit count, section index and prerequisite claim in an answer against the Schedule of Classes. A failed check goes back to the model with the exact problems, up to 3 tries, and an answer that never passes is not shown. Answers that used web search skip the check and show their sources instead.
- **Tool budget**: up to 8 tool rounds per question (4 for a local Ollama model, whose 8k context fills up sooner). One loop serves all three providers (`lib/llm/loop.ts`). On the last round the model is told its tools are gone and answers from what it has. Tool-call markup is never shown to the student.
- **Rate limits** (`lib/guard/`): chat per visitor per 10 minutes plus a sliding global cap, and new planner guests per visitor per hour.

Chat history stays in the browser. Saved chats live in `localStorage` (up to 30), and each request sends its own prior turns (the last 40 are used). The server stores no conversations and needs no login.

## Run locally

Needs Node 22 and PostgreSQL. Chat runs with a local [Ollama](https://ollama.com) model and no keys; the Plan page and the degree tools need an AtlasRU API key, which AtlasRU's maintainer issues on request.

```bash
npm install
cp .env.example .env.local   # then fill in the values below
psql "$DATABASE_URL" -f db/migrations/001_soc_courses.sql
npm run dev

# In another terminal: import a Schedule of Classes term (Spring 2027, New Brunswick)
curl -X POST http://localhost:3000/api/soc/import \
  -H "Content-Type: application/json" \
  -d '{"year":2027,"term":"1","campus":"NB"}'
```

| Variable | What it does |
|---|---|
| `LLM_PROVIDER` | `ollama` (default), `gemini` or `deepseek` |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | Local model, e.g. `ollama pull hf.co/Qwen/Qwen3-4B-GGUF:Q4_K_M` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | When `LLM_PROVIDER=gemini` |
| `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` | When `LLM_PROVIDER=deepseek` |
| `ATLASRU_API_KEY`, `ATLASRU_API_URL` | Degree Navigator data and the Plan page's planning engine |
| `DATABASE_URL` | Postgres for Schedule of Classes snapshots |
| `IMPORT_SECRET` | Required in production for `POST /api/soc/import` |
| `TAVILY_API_KEY` | Web and Rutgers site search. `WEB_SEARCH_TOOL_ENABLED=false` or `RUTGERS_WEB_TOOLS_ENABLED=false` turns them off |
| `CHAT_LIMIT_PER_IP`, `CHAT_GLOBAL_LIMIT`, `CHAT_GLOBAL_WINDOW_HOURS` | Chat rate limits |

Every key stays server-side; never prefix one with `NEXT_PUBLIC_`. Restart `npm run dev` after changing env. A hosted deploy can't reach a laptop's Ollama.

```bash
npm test          # vitest
npm run lint
npx tsc --noEmit
```

## API

| Route | What it does |
|---|---|
| `POST /api/chat` | `{ "message": "...", "messages"?: [{ "role": "user" \| "assistant", "content": "..." }] }` → `{ "answer", "steps" }` |
| `/api/engine/*` | Plan page routes, forwarded to the planning engine as the visitor's guest student |
| `POST /api/engine/advisor/chat/stream` | The Plan page's "Ask RU Advisor" panel (server-sent events) |
| `GET /api/atlas/degrees?q=computer%20science` | Search Degree Navigator programs |
| `GET /api/atlas/degrees/{id}` | One program's requirements |
| `GET /api/atlas/degrees/for-course?code=198:111` | Requirements a course counts toward |
| `POST /api/soc/import` | Snapshot a Schedule of Classes term into Postgres (`x-import-secret` header) |
| `GET /api/soc/courses` | Read the stored snapshot |

```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"Which sections of 01:198:211 are open?"}'
```

More detail: `docs/atlasru-integration.md` (Degree Navigator routes) and `docs/schedule-of-classes.md` (SOC import).

## Data notes

- Live sections, meeting times and open/closed status come from Rutgers' Schedule of Classes, never from AtlasRU's term-agnostic catalog history.
- The default term follows the registration calendar: from November it is next Spring; from April it is Fall.
- New Brunswick is assumed unless the student names Newark or Camden.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). The Plan page UI in `atlas/` comes from [AtlasRU](https://atlasru.com) and is released here under the same license.
