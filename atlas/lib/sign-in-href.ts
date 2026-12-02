"use client"

import { useEffect, useState } from "react"

/** `/auth` that returns to this page after sign-in, query included, so an
 * email link's `?term=` survives. Call from an event handler (reads `window`). */
export function signInHref(): string {
  if (typeof window === "undefined") return "/auth"
  return `/auth?next=${encodeURIComponent(window.location.pathname + window.location.search)}`
}

/** `signInHref()` for render: `/auth` on the server and first paint, then the
 * real href after mount, so hydration matches. */
export function useSignInHref(): string {
  const [href, setHref] = useState("/auth")
  useEffect(() => setHref(signInHref()), [])
  return href
}
