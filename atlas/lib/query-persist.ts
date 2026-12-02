import { get, set, del } from "idb-keyval"
import type { PersistedClient, Persister } from "@tanstack/react-query-persist-client"

import { APP_RELEASE } from "@/atlas/lib/app-runtime"

// Where the dehydrated React Query cache lives between reloads. Bump the suffix
// on any breaking change to the persisted shape (also handled by `buster` in the
// provider, which invalidates on that value changing).
const IDB_KEY = "atlasru.rq-cache.v1"
const CRASH_RECOVERY_KEY = `atlasru.rq-cache-recovery.${APP_RELEASE}`

// How long a persisted cache stays usable before it's discarded on restore.
// Must be <= the QueryClient's gcTime or entries get evicted before restore.
export const CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 7 // 7 days

// Sign-out disables further writes before deleting. PersistQueryClientProvider
// keeps a live subscription on the query cache, and queryClient.clear() removes
// queries one by one — each removal is a cache event that queues a fresh
// persistClient() write via notifyManager's setTimeout(0) flush. That write is
// async (its own IDB transaction) and isn't awaited by the subscriber, so it can
// land *after* clearPersistedQueryCache()'s delete, leaving a stale (empty)
// key behind. Rather than race that timing, persistClient becomes a no-op once
// disabled — reset happens for free since sign-out always hard-navigates.
let persistDisabled = false

// IndexedDB persister. localStorage (the sync persister's default) tops out
// around 5 MB and a full course list blows past that, so we use IDB via
// idb-keyval. This holds the same user data the session cache already does, so
// it is cleared on sign-out (see clearPersistedQueryCache) for shared machines.
export function createIDBPersister(): Persister {
  return {
    // Safari refuses IndexedDB in private browsing. The app works fine without
    // this cache, so a failed write stops writes for the session and a failed read restores nothing.
    persistClient: (client: PersistedClient) =>
      persistDisabled
        ? Promise.resolve()
        : set(IDB_KEY, client).catch(() => {
            persistDisabled = true
          }),
    restoreClient: () => get<PersistedClient>(IDB_KEY).catch(() => undefined),
    removeClient: () => del(IDB_KEY),
  }
}

/** Wipe the persisted cache (sign-out). Best-effort — never throw at the caller. */
export function clearPersistedQueryCache(): Promise<void> {
  persistDisabled = true
  return del(IDB_KEY).catch(() => {})
}

/**
 * Claim one persisted-cache recovery attempt for this build and browser tab.
 * Returning false is intentional when sessionStorage is unavailable: without
 * a durable guard, an unrelated code error could otherwise reload forever.
 */
export async function recoverFromPersistedQueryCrash(): Promise<boolean> {
  if (typeof window === "undefined") return false
  try {
    if (window.sessionStorage.getItem(CRASH_RECOVERY_KEY)) return false
    window.sessionStorage.setItem(CRASH_RECOVERY_KEY, "1")
  } catch {
    return false
  }
  await clearPersistedQueryCache()
  return true
}
