// Operator dashboard reads and actions. Every endpoint is gated server-side by AdminGuard.
//
// Split out of the 2,796-line lib/api.ts (#645). Re-exported from ./index,
// so no import path outside this directory changes.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { Calendar, CalendarSummary } from "../types"
import { requestJson } from "./client"
import { QUERY_KEYS } from "./keys"
import type { AdvisorQuota } from "./advisor"
import { useSession } from "./auth"

// ── Admin (operator-only; every endpoint is gated server-side by AdminGuard) ──

export interface AdminUserRow {
  id: number
  email: string
  name: string | null
  major: string | null
  gradYear: string | null
  homeCampus: string | null
  createdAt: string
  lastActiveAt: string | null
  advisorTier: string
  emailVerified: boolean
  onboardingCompleted: boolean
  plan: "free" | "pro"
  completedCourses: number
  monitors: number
  savedCalendars: number
  conversations: number
  advisorTurns: number
  advisorCostUsd: number
  /** Accepted friendships only. A pending request is not a friend. */
  friends: number
  quota: AdvisorQuota
}

export interface AdminUsersParams {
  q?: string
  page?: number
  pageSize?: number
  sort?: "createdAt" | "lastActiveAt" | "name" | "email" | "gradYear" | "completedCourses" | "monitors" | "savedCalendars" | "conversations" | "advisorTurns" | "advisorCostUsd" | "friends"
  direction?: "asc" | "desc"
  hasCourses?: boolean
  hasMonitors?: boolean
  hasSavedCalendars?: boolean
  hasAdvisor?: boolean
  emailVerified?: boolean
  onboardingCompleted?: boolean
  plan?: "free" | "pro"
  advisorTier?: "standard" | "tester"
  campus?: string
  major?: string
  gradYear?: string
}

export interface AdminUsersResponse {
  items: AdminUserRow[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface AdminCompletedCourse {
  subject: string
  number: string
  courseName: string | null
  grade: string | null
  semester: string | null
  /** Null for rows imported before the column existed, and for manual adds. */
  credits: number | null
  provenance: "transcript_verified" | "student_added" | "assumed" | "transfer_pending"
  assumptionExpiresAt: string | null
}

export interface AdminGpaSummary {
  /** Null when nothing is GPA-eligible, rather than a misleading 0.00. */
  gpa: number | null
  credits: number
  qualityPoints: number
  countedRows: number
  /** Counted rows whose credits were unknown and assumed, so the caller can say
   * how much of an estimate this GPA is instead of presenting it as exact. */
  estimatedRows: number
}

export interface AdminMonitor {
  id: number
  courseCode: string | null
  indexNumber: number | null
  sectionNumber: string | null
  year: string
  term: string
  campus: string
  instructor: string | null
  email: string | null
  wasOpen: number
  notified: number
  notifiedAt: string | null
  createdAt: string | null
}

export interface AdminSavedPlan {
  id: number
  name: string | null
  year: string
  term: string
  campus: string
  createdAt: string
}

/** One course on the student's Plan board, with its catalog title when known. */
export interface AdminPlannedCourse {
  subject: string
  number: string
  year: string
  term: string
  title: string | null
  credits: string | null
}

export interface AdminConversationMeta {
  id: number
  title: string | null
  createdAt: string
  updatedAt: string
  turns: number
}

export interface AdminUserDetail {
  user: {
    id: number
    email: string
    name: string | null
    picture: string | null
    major: string | null
    homeCampus: string | null
    gradYear: string | null
    createdAt: string
    lastActiveAt: string | null
    emailVerified: boolean
    onboardingCompletedAt: string | null
    advisorTier: string
    lastTerm: string | null
    lastYear: string | null
  }
  quota: AdvisorQuota
  completedCourses: AdminCompletedCourse[]
  gpa: AdminGpaSummary
  monitors: AdminMonitor[]
  savedPlans: AdminSavedPlan[]
  plannedCourses: AdminPlannedCourse[]
  friends: AdminFriend[]
  conversations: AdminConversationMeta[]
}

/** The other person on an accepted friendship, already resolved server-side:
 *  which side of the row a user sits on records who sent the request, not who
 *  the friend is. */
export interface AdminFriend {
  id: number
  name: string | null
  email: string
  friendsSince: string | null
}

export interface AdminTurn {
  id: number
  userText: string
  responseText: string
  status: string
  feedback: number | null
  feedbackReason: string | null
  createdAt: string
  costUsd: number | null
  modelCalls: number | null
}

export interface AdminConversationDetail {
  conversation: { id: number; userId: number; title: string | null; createdAt: string; updatedAt: string }
  turns: AdminTurn[]
}

export function useAdminUsers(params: AdminUsersParams = {}, enabled = true) {
  const { data: session } = useSession()
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value))
  })
  return useQuery<AdminUsersResponse>({
    // `params` is part of the key for pagination, and that is also what makes
    // this endpoint's move from a bare array to { items, page, total } safe:
    // entries the old build persisted sit under ["admin-users"] alone and can
    // never be restored into this hook. Collapsing the key back to a constant
    // would hand the new component the old array shape from IndexedDB, so it
    // needs a QUERY_CACHE_BUSTER bump if it is ever done.
    queryKey: ["admin-users", params],
    queryFn: () => requestJson<AdminUsersResponse>(`/admin/users?${query.toString()}`),
    enabled: !!session?.isAdmin && enabled,
  })
}

export type AdminAnalyticsSection = "overview" | "product" | "reliability" | "ai-billing"
export type AdminAnalyticsRange = "7d" | "30d" | "90d" | "365d"
export type AdminAnalyticsEnvironment = "production" | "development" | "all"

export interface AdminAnalyticsPoint { date: string; value: number }
export interface AdminAnalyticsSeries { key: string; label: string; points: AdminAnalyticsPoint[] }
export interface AdminAnalyticsRow { key: string; label: string; value: number }
export interface AdminAnalyticsData {
  kpis?: Array<{ key: string; label: string; value: number; format?: "number" | "percent" | "usd" }>
  series?: AdminAnalyticsSeries[]
  breakdowns?: Array<{ key: string; label: string; rows: AdminAnalyticsRow[] }>
  funnel?: Array<{ key: string; label: string; users: number; previousConversion: number | null; overallConversion: number }>
  posthogUsage?: { events: number; freeAllowance: number; utilization: number; estimatedOverageUsd: number }
}
export interface AdminAnalyticsEnvelope {
  data: AdminAnalyticsData | null
  generatedAt: string | null
  freshness: "fresh" | "stale" | "unavailable"
  range: AdminAnalyticsRange
  environment: AdminAnalyticsEnvironment
  identityCoverageStart: string | null
  posthogUrl: string | null
  warning: string | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function isAnalyticsData(value: unknown): value is AdminAnalyticsData {
  if (!isRecord(value)) return false

  const validKpi = (item: unknown) => isRecord(item) &&
    typeof item.key === "string" && typeof item.label === "string" &&
    isFiniteNumber(item.value) &&
    (item.format === undefined || item.format === "number" || item.format === "percent" || item.format === "usd")
  const validPoint = (item: unknown) => isRecord(item) &&
    typeof item.date === "string" && isFiniteNumber(item.value)
  const validSeries = (item: unknown) => isRecord(item) &&
    typeof item.key === "string" && typeof item.label === "string" &&
    Array.isArray(item.points) && item.points.every(validPoint)
  const validRow = (item: unknown) => isRecord(item) &&
    typeof item.key === "string" && typeof item.label === "string" && isFiniteNumber(item.value)
  const validBreakdown = (item: unknown) => isRecord(item) &&
    typeof item.key === "string" && typeof item.label === "string" &&
    Array.isArray(item.rows) && item.rows.every(validRow)
  const validFunnelStep = (item: unknown) => isRecord(item) &&
    typeof item.key === "string" && typeof item.label === "string" &&
    isFiniteNumber(item.users) &&
    (item.previousConversion === null || isFiniteNumber(item.previousConversion)) &&
    isFiniteNumber(item.overallConversion)
  const usage = value.posthogUsage

  return (value.kpis === undefined || (Array.isArray(value.kpis) && value.kpis.every(validKpi))) &&
    (value.series === undefined || (Array.isArray(value.series) && value.series.every(validSeries))) &&
    (value.breakdowns === undefined || (Array.isArray(value.breakdowns) && value.breakdowns.every(validBreakdown))) &&
    (value.funnel === undefined || (Array.isArray(value.funnel) && value.funnel.every(validFunnelStep))) &&
    (usage === undefined || (isRecord(usage) &&
      isFiniteNumber(usage.events) && isFiniteNumber(usage.freeAllowance) &&
      isFiniteNumber(usage.utilization) && isFiniteNumber(usage.estimatedOverageUsd)))
}

/**
 * Persisted React Query entries can outlive the build that wrote them. Keep an
 * old or partial admin analytics response from reaching render code that maps
 * arrays and formats numbers synchronously.
 */
export function normalizeAdminAnalyticsEnvelope(
  value: unknown,
  range: AdminAnalyticsRange,
  environment: AdminAnalyticsEnvironment,
): AdminAnalyticsEnvelope {
  const envelope = isRecord(value) ? value : {}
  const data = envelope.data === null || isAnalyticsData(envelope.data) ? envelope.data : null
  const invalidData = envelope.data !== undefined && envelope.data !== null && data === null
  const freshness = envelope.freshness === "fresh" || envelope.freshness === "stale" || envelope.freshness === "unavailable"
    ? envelope.freshness
    : "unavailable"

  return {
    data,
    generatedAt: typeof envelope.generatedAt === "string" ? envelope.generatedAt : null,
    freshness: invalidData ? "unavailable" : freshness,
    range: envelope.range === "7d" || envelope.range === "30d" || envelope.range === "90d" || envelope.range === "365d" ? envelope.range : range,
    environment: envelope.environment === "production" || envelope.environment === "development" || envelope.environment === "all" ? envelope.environment : environment,
    identityCoverageStart: typeof envelope.identityCoverageStart === "string" ? envelope.identityCoverageStart : null,
    posthogUrl: typeof envelope.posthogUrl === "string" ? envelope.posthogUrl : null,
    warning: invalidData
      ? "Saved analytics data was outdated. Refreshing will load a current dashboard."
      : typeof envelope.warning === "string" ? envelope.warning : null,
  }
}

export function useAdminAnalytics(section: AdminAnalyticsSection, range: AdminAnalyticsRange, environment: AdminAnalyticsEnvironment) {
  const { data: session } = useSession()
  return useQuery<unknown, Error, AdminAnalyticsEnvelope>({
    queryKey: ["admin-analytics", section, range, environment],
    queryFn: () => requestJson<AdminAnalyticsEnvelope>(`/admin/analytics/${section}?range=${range}&environment=${environment}`),
    select: (value) => normalizeAdminAnalyticsEnvelope(value, range, environment),
    enabled: !!session?.isAdmin,
    staleTime: 5 * 60 * 1000,
    // Admin data is small and opening this screen is deliberate. Revalidate on
    // entry so a safely-rejected old cache entry heals without user action.
    refetchOnMount: "always",
  })
}

export interface AdminPushStats {
  users: number
  devices: number
  byPlatform: { apple: number; other: number }
  pwa: { installedUsers: number; activeLast7d: number }
  configured: boolean
}

export function useAdminPushStats() {
  const { data: session } = useSession()
  return useQuery<AdminPushStats>({
    queryKey: ["admin-push-stats"],
    queryFn: () => requestJson<AdminPushStats>("/admin/push/stats"),
    enabled: !!session?.isAdmin,
  })
}

export function useAdminBroadcast() {
  return useMutation({
    mutationFn: (input: { title: string; body: string; url?: string; platform?: "all" | "apple" | "other" }) =>
      requestJson<{ devices: number; sent: number; failed: number }>("/admin/push/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
  })
}

export function useRefreshAdminAnalytics() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ section, range, environment }: { section: AdminAnalyticsSection; range: AdminAnalyticsRange; environment: AdminAnalyticsEnvironment }) =>
      requestJson<AdminAnalyticsEnvelope>(`/admin/analytics/${section}/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ range, environment }),
      }),
    onSuccess: (data, variables) => queryClient.setQueryData(["admin-analytics", variables.section, variables.range, variables.environment], data),
  })
}

export function useAdminUser(userId: number | null) {
  return useQuery<AdminUserDetail>({
    queryKey: ["admin-user", userId],
    queryFn: () => requestJson<AdminUserDetail>(`/admin/users/${userId}`),
    enabled: userId != null,
  })
}

export interface AdminUserCalendars {
  calendars: CalendarSummary[]
  activeId: number | null
}

/** The student's calendars, for the operator schedule picker. */
export function useAdminUserCalendars(userId: number | null) {
  return useQuery<AdminUserCalendars>({
    queryKey: ["admin-user-calendars", userId],
    queryFn: () => requestJson<AdminUserCalendars>(`/admin/users/${userId}/calendars`),
    enabled: userId != null,
  })
}

/** One of the student's calendars in full, including its sections. */
export function useAdminUserCalendar(userId: number | null, calendarId: number | null) {
  return useQuery<Calendar>({
    queryKey: ["admin-user-calendar", userId, calendarId],
    queryFn: () => requestJson<Calendar>(`/admin/users/${userId}/calendars/${calendarId}`),
    enabled: userId != null && calendarId != null,
  })
}

/** Copy the student's calendar into the operator's own account. Invalidates the
 * operator's calendar list so the new copy appears in their own Schedule tab. */
export function useCopyUserCalendarToMe() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, calendarId }: { userId: number; calendarId: number }) =>
      requestJson<Calendar>(`/admin/users/${userId}/calendars/${calendarId}/copy`, {
        method: "POST",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.calendars })
    },
  })
}

export interface AdminUserActivity {
  items: Array<{ timestamp: string; event: string; route: string | null; method: string | null; failureKind: string | null; stepId: string | null; source: string | null }>
  posthogUrl: string | null
  warning: string | null
}

export function useAdminUserActivity(userId: number | null) {
  return useQuery<AdminUserActivity>({
    queryKey: ["admin-user-activity", userId],
    queryFn: () => requestJson<AdminUserActivity>(`/admin/users/${userId}/activity`),
    enabled: userId != null,
    staleTime: 60 * 1000,
  })
}

export interface AdminUserVisit {
  sessionId: string
  startedAt: string
  endedAt: string
  durationSeconds: number
  events: number
  paths: string[]
}

export interface AdminUserVisitDay {
  date: string // YYYY-MM-DD, New York
  visits: number
  totalSeconds: number
  firstAt: string
  lastAt: string
}

export interface AdminUserVisits {
  visits: AdminUserVisit[]
  days: AdminUserVisitDay[]
  warning: string | null
}

/** PostHog sessions for one user: when they came and for how long. */
export function useAdminUserVisits(userId: number | null) {
  return useQuery<AdminUserVisits>({
    queryKey: ["admin-user-visits", userId],
    queryFn: () => requestJson<AdminUserVisits>(`/admin/users/${userId}/visits`),
    enabled: userId != null,
    staleTime: 60 * 1000,
  })
}

/** Operator friend edits; both refresh the user record so the list updates. */
export function useAdminAddFriend() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, target }: { userId: number; target: string }) =>
      requestJson<{ friend: AdminFriend }>(`/admin/users/${userId}/friends`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      }),
    onSuccess: (_data, { userId }) => queryClient.invalidateQueries({ queryKey: ["admin-user", userId] }),
  })
}

export function useAdminRemoveFriend() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, friendId }: { userId: number; friendId: number }) =>
      requestJson<{ ok: boolean }>(`/admin/users/${userId}/friends/${friendId}`, { method: "DELETE" }),
    onSuccess: (_data, { userId }) => queryClient.invalidateQueries({ queryKey: ["admin-user", userId] }),
  })
}

export function useAdminConversation(conversationId: number | null) {
  return useQuery<AdminConversationDetail>({
    queryKey: ["admin-conversation", conversationId],
    queryFn: () => requestJson<AdminConversationDetail>(`/admin/conversations/${conversationId}`),
    enabled: conversationId != null,
  })
}

export function useSetUserTier() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, tier }: { userId: number; tier: "standard" | "tester" }) =>
      requestJson<{ ok: boolean }>(`/admin/users/${userId}/tier`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier }),
      }),
    onSuccess: (_d, { userId }) => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] })
      queryClient.invalidateQueries({ queryKey: ["admin-user", userId] })
    },
  })
}

export function useResetUserQuota() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: number) =>
      requestJson<{ ok: boolean }>(`/admin/users/${userId}/reset-quota`, { method: "POST" }),
    onSuccess: (_d, userId) => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] })
      queryClient.invalidateQueries({ queryKey: ["admin-user", userId] })
    },
  })
}

// ── Admin: Atlas Pro grants ──
export interface AdminGrant {
  id: number
  source: string
  grantedAt: string
  expiresAt: string | null
  revokedAt: string | null
  reference: string | null
}
export interface AdminUserGrants {
  plan: "free" | "pro"
  grants: AdminGrant[]
}
export function useAdminUserGrants(userId: number | null) {
  return useQuery<AdminUserGrants>({
    queryKey: ["admin-user-grants", userId],
    queryFn: () => requestJson<AdminUserGrants>(`/billing/admin/grants?userId=${userId}`),
    enabled: userId != null,
  })
}
function invalidateGrants(queryClient: ReturnType<typeof useQueryClient>, userId: number) {
  queryClient.invalidateQueries({ queryKey: ["admin-user-grants", userId] })
  queryClient.invalidateQueries({ queryKey: ["admin-user", userId] })
}
// Grant Pro to a user. durationDays null = perpetual comp; a number = time-boxed.
export function useGrantPro() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, durationDays }: { userId: number; durationDays: number | null }) =>
      requestJson<AdminGrant>("/billing/admin/grant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, source: "comp", durationDays, reference: "admin dashboard" }),
      }),
    onSuccess: (_d, { userId }) => invalidateGrants(queryClient, userId),
  })
}
export function useRevokePro() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: number) =>
      requestJson<{ revoked: number }>("/billing/admin/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      }),
    onSuccess: (_d, userId) => invalidateGrants(queryClient, userId),
  })
}

// Permanently delete a user and all their data (irreversible). The backend runs
// the cascade + FK-less-log purge in one transaction.
export function useDeleteUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: number) =>
      requestJson<{ ok: boolean }>(`/admin/users/${userId}`, { method: "DELETE" }),
    onSuccess: (_d, userId) => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] })
      queryClient.removeQueries({ queryKey: ["admin-user", userId] })
    },
  })
}

// ── Runtime settings: the seat + catalog timers (admin → Settings) ──
// Shape mirrors server/src/runtime-settings. Saved values apply on the
// server's next tick; there is no redeploy.

export type RuntimeSettingKey =
  | "seatAlertCheckMs"
  | "courseSeatRefreshMs"
  | "summerSeatRefreshMs"
  | "catalogRefreshHourEastern"

export interface RuntimeSetting {
  key: RuntimeSettingKey
  label: string
  description: string
  /** `ms` is a duration; `hour` is an hour of the day, 0-23, Eastern. */
  unit: "ms" | "hour" | "term"
  defaultValue: number
  min: number
  max: number
  value: number
  isDefault: boolean
  updatedAt: string | null
  updatedBy: string | null
}

const RUNTIME_SETTINGS_KEY = ["admin-runtime-settings"] as const

export function useAdminRuntimeSettings() {
  const { data: session } = useSession()
  return useQuery<RuntimeSetting[]>({
    queryKey: RUNTIME_SETTINGS_KEY,
    queryFn: () => requestJson<RuntimeSetting[]>("/admin/settings"),
    enabled: !!session?.isAdmin,
  })
}

export function useUpdateRuntimeSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (changes: Partial<Record<RuntimeSettingKey, number>>) =>
      requestJson<RuntimeSetting[]>("/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      }),
    onSuccess: (data) => queryClient.setQueryData(RUNTIME_SETTINGS_KEY, data),
  })
}

export function useResetRuntimeSetting() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (key: RuntimeSettingKey) =>
      requestJson<RuntimeSetting[]>(`/admin/settings/${key}`, { method: "DELETE" }),
    onSuccess: (data) => queryClient.setQueryData(RUNTIME_SETTINGS_KEY, data),
  })
}
