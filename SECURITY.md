# Security

Please don't report security problems in public issues.

Use GitHub's private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. Include the affected route or file, steps to reproduce, and the impact you expect.

This is a student project maintained on a best-effort basis; we will reply as soon as we can.

## Scope notes

- Every API key stays on the server. A key that reaches the browser is a bug.
- `/api/engine/*` forwards only an allowlist of planner routes (`lib/engine/allowlist.ts`).
- `read_rutgers_page` fetches only `https://*.rutgers.edu`, and re-checks every redirect.
- Rate limits are in memory for a single server instance (`lib/guard/rateLimit.ts`).
