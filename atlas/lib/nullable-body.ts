/**
 * The wire format for an endpoint that can legitimately answer "nothing".
 *
 * Nest/Express serializes a controller's top-level `return null` as an **empty
 * 200 body**, not as the four characters `null`. `Response.json()` throws on an
 * empty body, so parsing these endpoints strictly turns a normal, successful
 * "you have no active calendar" into a reported `invalid_response` failure. `/calendars/active` and
 * `/graduation/my-progress` both answer this way.
 *
 * Both encodings mean the same thing, so both parse to `null`. Anything else
 * that fails to parse is a genuine malformed response and still throws.
 */
export function parseNullableBody<T>(body: string): T | null {
  if (body.trim() === "") return null
  return JSON.parse(body) as T | null
}
