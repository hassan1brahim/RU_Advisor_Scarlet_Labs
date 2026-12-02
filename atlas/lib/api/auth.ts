// Session, sign-in/up, password reset, email verification, profile and billing config.
//
// Split out of the 2,796-line lib/api.ts (#645). Re-exported from ./index,
// so no import path outside this directory changes.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import posthog from "@/atlas/lib/posthog-stub"
import type { Changelog, Term, User } from "../types"
import { clearStoredRef, getStoredRef } from "@/atlas/lib/referral"
import { clearPersistedQueryCache } from "@/atlas/lib/query-persist"
import { captureBeforeUnload } from "@/atlas/lib/analytics"
import { requestJson, requestNullableJson, requestVoid, readCachedSession, writeCachedSession, clearCachedSession } from "./client"
import { QUERY_KEYS } from "./keys"

// Auth
/** Tell the server this session is running as the installed PWA (standalone).
 * Fire-and-forget: adoption telemetry must never disrupt the app. */
export function reportPwaSeen(): void {
  void requestVoid("/auth/pwa-seen", { method: "POST" }).catch(() => {})
}

export function useSession(enabled = true) {
  return useQuery<User | null>({
    queryKey: ["session"],
    enabled,
    queryFn: async () => {
      const user = await requestNullableJson<User>("/auth/me")
      writeCachedSession(user)
      return user
    },
    initialData: readCachedSession,
    // Treat the cached session as stale so a fresh page load still revalidates
    // against /auth/me in the background — otherwise staleTime would trust an
    // expired session (and 401 every private query) for up to 5 minutes.
    initialDataUpdatedAt: 0,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })
}

export function useGoogleSignIn() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (credential: string) =>
      requestJson<User>("/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential, referralCode: getStoredRef() ?? undefined }),
      }),
    onSuccess: (user) => {
      clearStoredRef()
      writeCachedSession(user)
      queryClient.setQueryData(["session"], user)
      queryClient.invalidateQueries()
    },
  })
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (creds: { email: string; password: string }) =>
      requestJson<User>("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(creds),
      }),
    onSuccess: (user) => {
      writeCachedSession(user)
      queryClient.setQueryData(["session"], user)
      queryClient.invalidateQueries()
    },
  })
}

export function useRegister() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (creds: { email: string; password: string; name?: string }) =>
      requestJson<User>("/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...creds, referralCode: getStoredRef() ?? undefined }),
      }),
    onSuccess: (user) => {
      clearStoredRef()
      writeCachedSession(user)
      queryClient.setQueryData(["session"], user)
      queryClient.invalidateQueries()
    },
  })
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) =>
      requestJson<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      }),
  })
}

export function useResetPassword() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (args: { token: string; password: string }) =>
      requestJson<User>("/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(args),
      }),
    onSuccess: () => queryClient.invalidateQueries(),
  })
}

export function useVerifyEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (code: string) =>
      requestJson<{ emailVerified: boolean }>("/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["session"] })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.referral })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.advisorQuota })
    },
  })
}

export function useResendVerification() {
  return useMutation({
    mutationFn: () =>
      requestJson<{ message: string }>("/auth/resend-verification", {
        method: "POST",
      }),
  })
}

// Start an Atlas Pro (Semester Pass) purchase: asks the server for a Stripe
// Checkout URL and hands it back for the caller to redirect to. The entitlement
// is granted by the webhook after payment, never by the success redirect.
export function useStartProCheckout() {
  return useMutation({
    mutationFn: () =>
      requestJson<{ url: string }>("/billing/checkout", { method: "POST" }),
  })
}

export interface BillingConfig {
  // True only when Stripe is wired AND Pro sales are switched on. Every upgrade
  // CTA is gated on this, so the surface stays hidden until sales go live.
  upgradeAvailable: boolean
  priceLabel: string | null
  semesterPassDays: number
}

// Public billing flags (no auth needed). Drives whether upgrade CTAs render.
export function useBillingConfig(enabled = true) {
  return useQuery<BillingConfig>({
    queryKey: ["billing-config"],
    enabled,
    queryFn: () => requestJson<BillingConfig>("/billing/config"),
    staleTime: 5 * 60 * 1000,
  })
}

/**
 * Dismiss a one-time feature announcement for this USER, on every device.
 *
 * The cached session is updated optimistically so the popup cannot flash back
 * on the next mount while /auth/me is still revalidating. A failed write just
 * means the notice returns on a later load, which is the right direction to
 * fail: the student sees it again rather than silently never seeing it.
 */
/**
 * The "What's new" changelog, newest first.
 *
 * Deliberately NOT part of the session payload. Keeping the session shape at
 * `announcement: string | null` means no persisted React Query entry written by
 * an older build can be restored into code expecting a richer shape, so this
 * ships without a QUERY_CACHE_BUSTER bump. This is a brand new query key, so
 * there is nothing stale in any device's IndexedDB to restore.
 */
export function useAnnouncements(enabled = true) {
  return useQuery<Changelog>({
    queryKey: QUERY_KEYS.announcements,
    enabled,
    queryFn: () => requestJson<Changelog>("/auth/announcements"),
    staleTime: 5 * 60 * 1000,
  })
}

/**
 * Mark the whole changelog read, because the user opened "What's new".
 *
 * The caller snapshots which entries were unseen BEFORE firing this, so the
 * panel can still show what was new in this visit while the badge clears.
 */
export function useMarkAnnouncementsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => requestVoid("/auth/announcements-read", { method: "POST" }),
    onMutate: () => {
      // Clear the badge on the next frame. A failed write just means the badge
      // returns on a later load, which is the right direction to fail.
      const current = queryClient.getQueryData<Changelog>(QUERY_KEYS.announcements)
      if (current) {
        queryClient.setQueryData<Changelog>(QUERY_KEYS.announcements, {
          entries: current.entries.map((e) => ({ ...e, seen: true })),
          unseen: 0,
        })
      }
      const session = queryClient.getQueryData<User | null>(["session"])
      if (session?.announcement) {
        const next = { ...session, announcement: null }
        writeCachedSession(next)
        queryClient.setQueryData(["session"], next)
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.announcements })
      queryClient.invalidateQueries({ queryKey: ["session"] })
    },
  })
}

export function useDismissAnnouncement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (key: string) =>
      requestVoid("/auth/announcement-seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      }),
    onMutate: (key: string) => {
      const current = queryClient.getQueryData<User | null>(["session"])
      if (current && current.announcement === key) {
        const next = { ...current, announcement: null }
        writeCachedSession(next)
        queryClient.setQueryData(["session"], next)
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["session"] })
      // The dismissal also quiets any other eligible popup server-side, so the
      // changelog's seen flags and unseen count are both stale now.
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.announcements })
    },
  })
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (patch: { major?: string; homeCampus?: string; gradYear?: string; hideScheduleFromFriends?: boolean; hideClassLocations?: boolean; lastTerm?: Term; lastYear?: string; onboardingStep?: number; onboardingCompleted?: boolean; onboardingDismissed?: boolean }) =>
      requestJson<User>("/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      }),
    onSuccess: (user, patch) => {
      writeCachedSession(user)
      queryClient.setQueryData(["session"], user)
      queryClient.invalidateQueries({ queryKey: ["session"] })
      // A changed major/home-campus makes the degree audit and the school-aware
      // Core audit stale. useMyGraduationProgress uses a fixed ["graduation-progress",
      // "me"] key (it no longer varies by degree id), so nothing else refetches it
      // on a degree change — invalidate it here. Scope to those two fields so the
      // routine onboardingStep writes fired on every tour step don't refetch the
      // heavy audits mid-showcase.
      if (patch.major !== undefined || patch.homeCampus !== undefined) {
        queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
        queryClient.invalidateQueries({ queryKey: ["graduation-core"] })
      }
    },
  })
}

export interface DemoTemplateOption {
  id: string
  label: string
}

/** Check a demo code without using it up; resolves to the sample students on offer. */
export function checkDemoCode(code: string) {
  return requestJson<{ templates: DemoTemplateOption[] }>("/auth/demo/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  })
}

/** Redeem a demo code into a fresh account (a sample student, or empty when `template` is null). */
export function useDemoRedeem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (args: { code: string; template: string | null }) =>
      requestJson<User>("/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: args.code, template: args.template ?? undefined }),
      }),
    onSuccess: async () => {
      // The demo replaces whoever was signed in on this browser, so drop their
      // cached data the same way sign-out does, then load the app fresh.
      posthog.reset()
      posthog.register({ is_demo: true })
      clearCachedSession()
      queryClient.clear()
      await clearPersistedQueryCache()
      if (typeof window !== "undefined") window.location.assign("/home")
    },
  })
}

export function useSignOut() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => requestVoid("/auth/logout", { method: "POST" }),
    onSuccess: async () => {
      posthog.reset()
      // Hard-navigate home after clearing the cache: a full reload guarantees the
      // signed-out state everywhere and dismisses the profile popover, so signing
      // out is unmistakable rather than a silent in-place state flip.
      clearCachedSession()
      queryClient.clear()
      // Also drop the persisted (IndexedDB) copy so a shared machine doesn't keep
      // the signed-out user's data. Await it before the hard navigation so the
      // IndexedDB delete transaction has a chance to commit before page unload.
      await clearPersistedQueryCache()
      if (typeof window !== "undefined") window.location.assign("/home")
    },
  })
}

/** Aggregate shape-of-account signal the server returns when an account is
 *  deleted, so the churn event can carry real numbers. No personal data. */
export interface AccountDeletionSummary {
  accountAgeDays: number | null
  onboardingDone: boolean
  completedCount: number
  advisorTurns: number
  monitorCount: number
  friendCount: number
  savedPlanCount: number
  homeCampus: string | null
}

/** Deletes the account for good, then tears down the session exactly like
 * useSignOut — the account is gone server-side, so any surviving cached data on
 * this device would render as a ghost signed-in state. */
export function useDeleteAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () =>
      requestJson<{ ok: boolean; summary?: AccountDeletionSummary }>("/auth/account", {
        method: "DELETE",
      }),
    onSuccess: async (res) => {
      // Churn is invisible without this. The delete is a hard delete and we
      // never call identify(), so a departed account previously left nothing
      // behind but a gap in the id sequence — the only way to count deletions
      // was to diff the user table against a backup.
      //
      // Captured BEFORE posthog.reset(), so it is attributed to the person who
      // left rather than to a fresh anonymous id, and over sendBeacon, because
      // the hard navigation below would otherwise abandon the queued request.
      // Carries no personal data: shape-of-account signal only.
      captureBeforeUnload("account_deleted", {
        days_since_signup: res.summary?.accountAgeDays ?? null,
        onboarding_completed: res.summary?.onboardingDone ?? null,
        completed_courses: res.summary?.completedCount ?? null,
        advisor_turns: res.summary?.advisorTurns ?? null,
        monitors: res.summary?.monitorCount ?? null,
        friends: res.summary?.friendCount ?? null,
        saved_plans: res.summary?.savedPlanCount ?? null,
        home_campus: res.summary?.homeCampus ?? null,
      })
      posthog.reset()
      clearCachedSession()
      queryClient.clear()
      await clearPersistedQueryCache()
      // Land signed-out on the marketing root rather than /home.
      if (typeof window !== "undefined") window.location.assign("/")
    },
  })
}
