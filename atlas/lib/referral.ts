const REF_KEY = "atlasru.ref"

export function captureReferralFromUrl(): void {
  if (typeof window === "undefined") return
  const code = new URLSearchParams(window.location.search).get("ref")?.trim()
  if (!code) return
  try {
    window.localStorage.setItem(REF_KEY, code)
  } catch { /* ignore private-mode storage failures */ }
}

export function getStoredRef(): string | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage.getItem(REF_KEY)
  } catch {
    return null
  }
}

export function clearStoredRef(): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(REF_KEY)
  } catch { /* ignore */ }
}
