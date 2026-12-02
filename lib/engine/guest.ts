import "server-only";

/** Cookie holding the planning engine's one-day guest token. */
export const GUEST_COOKIE = "rua_guest";

export interface GuestSession {
  token: string;
  expires_at: string;
}

export function engineBase(): string {
  const url = process.env.ATLASRU_API_URL?.trim() || "https://api.atlasru.com/api/public/v1";
  return url.replace(/\/public\/v1\/?$/, "");
}

export async function createGuest(): Promise<GuestSession | null> {
  const key = process.env.ATLASRU_API_KEY?.trim();
  if (!key) return null;
  const res = await fetch(`${engineBase()}/public/v1/guest-sessions`, {
    method: "POST",
    headers: { "X-API-Key": key },
    cache: "no-store",
  });
  return res.ok ? ((await res.json()) as GuestSession) : null;
}

/** GET a signed-in engine route as the guest; null when it fails. */
export async function engineGet<T>(path: string, token: string): Promise<T | null> {
  try {
    const res = await fetch(`${engineBase()}/${path}`, {
      headers: { cookie: `session=${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
