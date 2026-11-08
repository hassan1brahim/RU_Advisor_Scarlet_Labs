import { timingSafeEqual } from "node:crypto";

/** POST /api/soc/import needs `x-import-secret` = IMPORT_SECRET. Without the env var, only local dev may import. */
export function importAllowed(request: Request): boolean {
  const secret = process.env.IMPORT_SECRET?.trim();
  if (!secret) return process.env.NODE_ENV !== "production";

  const given = Buffer.from(request.headers.get("x-import-secret") ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
