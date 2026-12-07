# Contributing

Thanks for helping. RU Advisor is a student project, so small, focused pull requests are easiest to review.

## Setup

Follow **Run locally** in the [README](README.md). Chat works with a local Ollama model and no keys; the Plan page and degree tools need an AtlasRU API key.

## Before you open a pull request

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

CI runs the same four checks on every pull request.

## Guidelines

- One change per pull request, with a short description of what changed and why.
- Add or update tests for logic in `lib/` (Vitest, next to the file as `*.test.ts`).
- Keep every key server-side. Never add a `NEXT_PUBLIC_` variable for a secret.
- The agent must answer from tools, not model memory. New tools go in `lib/tools/registry.ts`; facts that can be checked against Rutgers data should be checked in `lib/truth/`.
- `atlas/` is the Plan page UI ported from AtlasRU. Prefer fixing behavior at its edges (`app/(planner)/`, `lib/engine/`) over rewriting it.

## Reporting bugs

Open an issue with what you did, what you expected, and what happened. For security problems, see [SECURITY.md](SECURITY.md) instead.
