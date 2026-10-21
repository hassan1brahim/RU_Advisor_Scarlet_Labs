# RU Advisor — Hassan's Sprint 1 scope

This checkout is intentionally limited to Hassan Ibrahim's three assigned Jira work items.

| Jira | Work item | Status in this checkout |
|---|---|---|
| T1-4 | Build a `POST` API for the chat bar | Pending |
| T1-8 | Call AtlasRU for Degree Navigator data | Degree search, degree lookup, and course-to-degree lookup implemented |
| T1-10 | Keyword tool over Degree Navigator and Schedule of Classes data | Degree Navigator foundation implemented; live Schedule of Classes integration pending |

## Current API surface

- `GET /api/atlas/degrees?q=computer%20science`
- `GET /api/atlas/degrees/{id}`
- `GET /api/atlas/degrees/for-course?code=198:111`

The AtlasRU API key stays server-side. Copy `.env.example` to `.env.local` and supply the
Scarlet Labs key before calling these routes. See `docs/atlasru-integration.md`.

## Scope boundary

This repository does not contain the chat UI, design experiments, image uploads, voice input,
or frontend tool selectors. Those are not part of T1-4, T1-8, or T1-10. The committed design
document remains as team-level reference material.

For live sections, meeting times, and open/closed status, T1-10 must use Rutgers' Schedule of
Classes source rather than treating AtlasRU's term-agnostic catalog history as live schedule data.
