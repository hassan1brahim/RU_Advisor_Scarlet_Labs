# AtlasRU Degree Navigator integration (T1-8)

## What each layer means

```text
Degree Navigator data in AtlasRU's PostgreSQL database
                       |
                       v
         AtlasRU read-only public REST API
                 /                 \
                v                   v
    AtlasRU MCP server       RU Advisor server client
    (tools for an LLM)       (`lib/atlasru/client.ts`)
                                      |
                                      v
                         `/api/atlas/degrees/...`
```

**MCP** means **Model Context Protocol**. It standardizes how an AI host discovers and calls tools.
It is not the database and it is not the Degree Navigator scraper. AtlasRU already has an MCP
server, and its `atlas_search_degrees` and `atlas_get_degree` tools call the same REST endpoints used
here. We therefore reuse AtlasRU instead of copying its database or scraping Degree Navigator again.

## Run it locally

1. Ask the AtlasRU operator for the `Scarlet Labs RU Advisor` API key.
2. Copy `.env.example` to `.env.local` and replace the placeholder. `.env.local` is ignored by Git.
3. Start the app with `npm run dev`.
4. Search for a program:

   ```bash
   curl "http://localhost:3000/api/atlas/degrees?q=computer%20science"
   ```

5. Take an `id` from that result and fetch the full Degree Navigator requirement template:

   ```bash
   curl "http://localhost:3000/api/atlas/degrees/731"
   ```

6. Find every degree requirement that names a course:

   ```bash
   curl "http://localhost:3000/api/atlas/degrees/for-course?code=198:111"
   ```

## How the code works

- `lib/atlasru/client.ts` is the data-access layer. `server-only` prevents accidental use in a
  browser bundle. It adds the secret key and converts non-2xx responses into typed errors.
- Route handlers validate untrusted URL parameters before calling the data-access layer.
- `cache: "no-store"` avoids serving stale Degree Navigator templates and avoids persisting an
  authenticated response in Next.js's data cache.
- The browser only calls RU Advisor's `/api/atlas/...` routes, so it never sees `ATLASRU_API_KEY`.
- A 429 response preserves AtlasRU's `Retry-After` header. Authentication and upstream failures are
  mapped to 502 so credential details are not exposed to clients.

## What this ticket does—and does not—cover

This completes the T1-8 boundary: search Degree Navigator programs and retrieve their structured
requirements from AtlasRU. These are program templates, not a student's personal degree audit.

T1-9 should ingest live Schedule of Classes data separately. T1-10 can then register thin agent
tools over both integrations. For example, an advisor receiving `CS` can call the schedule search
for open and closed sections and `searchAtlasDegrees({ query: "computer science" })` for matching
major/minor templates. The coordinator should cite each source and should not merge schedule data
and degree requirements into one untraceable answer.
