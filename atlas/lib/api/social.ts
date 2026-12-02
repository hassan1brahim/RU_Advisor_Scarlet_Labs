// Friends, requests, the social stream, availability blocks, events and orgs.
//
// Split out of the 2,796-line lib/api.ts (#645). Re-exported from ./index,
// so no import path outside this directory changes.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import type { Monitor, SemesterSelection, Term, OrgEvent, Organization, SocialEvent } from "../types"
import { requestJson } from "./client"
import { QUERY_KEYS } from "./keys"
import { useSession } from "./auth"

export interface SocialUser {
  id: number
  email: string
  name: string | null
  picture: string | null
}


export interface SocialFriend {
  friendshipId: number
  since: string
  /** Accepted friends carry majorName/gradYear; strangers and pending
   * requests get the bare SocialUser, so neither is exposed before you
   * are actually friends. */
  user: SocialUser & { majorName?: string | null; gradYear?: string | null }
}

export interface SocialRequest {
  id: number
  createdAt: string
  user: SocialUser
}

export interface SocialRequestsResponse {
  incoming: SocialRequest[]
  outgoing: SocialRequest[]
}

export function useSearchUsers(rawQuery: string) {
  const query = rawQuery.trim()
  return useQuery<{ users: SocialUser[] }>({
    queryKey: ["social", "user-search", query],
    queryFn: () => requestJson(`/social/users/search?q=${encodeURIComponent(query)}`),
    enabled: query.length >= 2,
    staleTime: 30 * 1000,
  })
}

export function useSocialFriends() {
  const { data: session } = useSession()
  return useQuery<SocialFriend[]>({
    queryKey: QUERY_KEYS.socialFriends,
    queryFn: () => requestJson<SocialFriend[]>("/social/friends"),
    enabled: !!session,
    // Live delivery is useSocialStream (SSE) pushing an invalidation the
    // instant a friend accepts. This is only a safety net in case that
    // connection silently drops without reconnecting — not the primary path,
    // so it's minutes, not seconds.
    refetchInterval: 5 * 60 * 1000,
    refetchOnReconnect: true,
  })
}

export function useSocialRequests() {
  const { data: session } = useSession()
  return useQuery<SocialRequestsResponse>({
    queryKey: QUERY_KEYS.socialRequests,
    queryFn: () => requestJson<SocialRequestsResponse>("/social/requests"),
    enabled: !!session,
    // Same reasoning as useSocialFriends — see useSocialStream.
    refetchInterval: 5 * 60 * 1000,
    refetchOnReconnect: true,
  })
}

/**
 * Live push for friend-request/accept/decline events via SSE
 * (`GET /social/stream`), so the Social tab updates instantly instead of
 * waiting on a poll — a friend request is someone else's action, so our own
 * mutation-based cache invalidation never sees it on its own. Mount this
 * once at the app-provider level; the connection closes when the provider
 * unmounts and reopens (with the browser's built-in backoff) if dropped.
 */
/**
 * Runs `run` now, or when the tab is next visible if it's hidden: browsers cut
 * off fetches from hidden tabs, so a refetch there just logs a failure (#974).
 */
export function whenVisible(run: () => void): { request: () => void; stop: () => void } {
  let owed = false
  const onVisibility = () => {
    if (document.visibilityState !== "hidden" && owed) {
      owed = false
      run()
    }
  }
  document.addEventListener("visibilitychange", onVisibility)
  return {
    request: () => {
      if (document.visibilityState === "hidden") owed = true
      else run()
    },
    stop: () => document.removeEventListener("visibilitychange", onVisibility),
  }
}

export function useSocialStream() {
  const { data: session } = useSession()
  const signedIn = !!session
  const queryClient = useQueryClient()
  useEffect(() => {
    // Depend on the boolean, not the session object — useSession's data gets
    // a new object reference on every background revalidation, which would
    // otherwise tear the connection down and reopen it constantly.
    if (!signedIn) return
    // A long-lived stream can't go through the Next.js "/api" rewrite: it
    // negotiates gzip with the browser and buffers the compressed output
    // until the connection ends, so nothing is ever flushed while it's open
    // — confirmed directly (curl without --compressed gets every byte
    // instantly; curl --compressed, matching what a real browser sends, gets
    // nothing at all). Same class of problem the Monitor WebSocket already
    // routes around by hitting the backend host directly; reusing that same
    // env var here (it's just "the backend's origin", not WS-specific).
    const protocol = window.location.protocol === "https:" ? "https:" : "http:"
    const backendHost = process.env.NEXT_PUBLIC_BACKEND_WS_HOST ?? "localhost:4010"
    const source = new EventSource(`${protocol}//${backendHost}/api/social/stream`, { withCredentials: true })
    const refetch = whenVisible(() => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.socialFriends })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.socialRequests })
    })
    const onSocialEvent = refetch.request
    source.addEventListener("friend_request", onSocialEvent)
    source.addEventListener("friend_accepted", onSocialEvent)
    source.addEventListener("friend_declined", onSocialEvent)
    // SSE doesn't buffer missed messages across a gap — if this connection
    // drops and reconnects for ANY reason (network blip, laptop sleep, a
    // remount tearing down and recreating this effect) there's a window
    // where an event fires server-side with nothing listening. Refetching on
    // every (re)connect closes that gap: a fresh connection always catches
    // up, regardless of why the old one went away.
    source.addEventListener("open", onSocialEvent)
    return () => {
      source.close()
      refetch.stop()
    }
  }, [signedIn, queryClient])
}

function invalidateSocial(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: QUERY_KEYS.socialFriends })
  queryClient.invalidateQueries({ queryKey: QUERY_KEYS.socialRequests })
  queryClient.invalidateQueries({ queryKey: ["social", "friend-schedules"] })
}

function invalidateAvailabilityBlocks(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["social", "availability-blocks"] })
  queryClient.invalidateQueries({ queryKey: ["social", "friend-schedules"] })
}

export function useSendFriendRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    // `request.status` was already on the wire and discarded here. Adding
    // someone who had already requested you auto-accepts, so this field is the
    // only thing separating "a request is now waiting on them" from "you are
    // friends as of this click" — two different outcomes behind one button.
    mutationFn: (query: string) =>
      requestJson<{ user: SocialUser; request?: { status: string } }>("/social/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      }),
    onSuccess: () => invalidateSocial(queryClient),
  })
}

export function useAcceptFriendRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => requestJson<{ friendship: { id: number; status: string } }>(`/social/requests/${id}/accept`, { method: "POST" }),
    // Optimistic: clear the pending request from the incoming list the instant
    // Accept is tapped. The new friend populates the friends list on reconcile
    // (we don't have the full SocialFriend shape to synthesize here).
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEYS.socialRequests })
      const prevRequests = queryClient.getQueryData<SocialRequestsResponse>(QUERY_KEYS.socialRequests)
      if (prevRequests) {
        queryClient.setQueryData<SocialRequestsResponse>(QUERY_KEYS.socialRequests, {
          ...prevRequests,
          incoming: prevRequests.incoming.filter((r) => r.id !== id),
        })
      }
      return { prevRequests }
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prevRequests) queryClient.setQueryData(QUERY_KEYS.socialRequests, ctx.prevRequests)
    },
    onSettled: () => invalidateSocial(queryClient),
  })
}

export function useDeclineFriendRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => requestJson<{ friendship: { id: number; status: string } }>(`/social/requests/${id}/decline`, { method: "POST" }),
    onSuccess: () => invalidateSocial(queryClient),
  })
}

export function useUnfriend() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => requestJson<{ ok: boolean }>(`/social/friends/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidateSocial(queryClient),
  })
}

export function useBlockUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => requestJson<{ friendship: { id: number; status: string } }>(`/social/block/${id}`, { method: "POST" }),
    onSuccess: () => invalidateSocial(queryClient),
  })
}

// A friend's schedule for one term, for the Social calendar overlay. Section
// identity only (hydrated to meeting times client-side, like your own calendar);
// `sharing:false` means the friend opted out of sharing.
export interface FriendScheduleSection {
  subject: string
  number: string
  index: number
  section: string | null
  title: string | null
  credits: string | null
}

export interface FriendBusyBlock {
  id: number
  day: string
  startMinute: number
  endMinute: number
  label: string | null
}

export interface FriendSchedule {
  friendId: number
  sharing: boolean
  hideLocations: boolean
  year: string | null
  term: string | null
  campus: string | null
  sections: FriendScheduleSection[]
  busyBlocks: FriendBusyBlock[]
}

export interface AvailabilityBlock {
  id: number
  year: string
  term: Term
  day: string
  startMinute: number
  endMinute: number
  label: string
  labelVisibleToFriends: boolean
  createdAt: string
  updatedAt: string
}

export interface AvailabilityBlockInput {
  year: string
  term: Term
  day: string
  startMinute: number
  endMinute: number
  label: string
  labelVisibleToFriends: boolean
}

export function useAvailabilityBlocks(semester: SemesterSelection) {
  const { data: session } = useSession()
  return useQuery<AvailabilityBlock[]>({
    queryKey: QUERY_KEYS.availabilityBlocks(semester.year, semester.term),
    queryFn: () => requestJson<AvailabilityBlock[]>(`/social/availability-blocks?term=${semester.term}&year=${semester.year}`),
    enabled: !!session,
    staleTime: 60 * 1000,
  })
}

export function useCreateAvailabilityBlock() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AvailabilityBlockInput) =>
      requestJson<AvailabilityBlock>("/social/availability-blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateAvailabilityBlocks(queryClient),
  })
}

export function useDeleteAvailabilityBlock() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => requestJson<{ ok: boolean }>(`/social/availability-blocks/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidateAvailabilityBlocks(queryClient),
  })
}

/** Fetch every accepted friend's privacy-filtered schedule in one request. */
export function useFriendSchedules(semester: SemesterSelection) {
  const { data: session } = useSession()
  return useQuery<FriendSchedule[]>({
    queryKey: ["social", "friend-schedules", semester.year, semester.term],
    queryFn: () => requestJson<FriendSchedule[]>(
      `/social/friends/schedules?term=${semester.term}&year=${semester.year}`,
    ),
    enabled: !!session,
    staleTime: 60 * 1000,
  })
}

export interface EventsParams {
  when?: "upcoming" | "now" | "all"
  category?: string
  orgId?: number
  from?: string
  to?: string
  take?: number
  skip?: number
}

export function useEvents(params: EventsParams = {}, enabled = true) {
  return useQuery<OrgEvent[]>({
    queryKey: QUERY_KEYS.events(params),
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: () => {
      const p = new URLSearchParams()
      p.set("when", params.when ?? "upcoming")
      if (params.category) p.set("category", params.category)
      if (params.orgId != null) p.set("orgId", String(params.orgId))
      if (params.from) p.set("from", params.from)
      if (params.to) p.set("to", params.to)
      if (params.take != null) p.set("take", String(params.take))
      if (params.skip != null) p.set("skip", String(params.skip))
      return requestJson<OrgEvent[]>(`/events?${p.toString()}`)
    },
  })
}

export function useSocialEvents(params: EventsParams = {}, enabled = true) {
  const { data: session } = useSession()
  return useQuery<SocialEvent[]>({
    queryKey: QUERY_KEYS.socialEvents(params),
    enabled: enabled && !!session,
    staleTime: 60 * 1000,
    // A friend's RSVP is only pushed to *our* cache via our own invalidation
    // on our own mutate — their change otherwise just sits in the backend
    // until something happens to refetch. Poll so friend attendance shows up
    // live instead of only after a manual refresh/refocus.
    refetchInterval: 30 * 1000,
    refetchOnReconnect: true,
    queryFn: () => {
      const p = new URLSearchParams()
      p.set("when", params.when ?? "upcoming")
      if (params.category) p.set("category", params.category)
      if (params.orgId != null) p.set("orgId", String(params.orgId))
      if (params.take != null) p.set("take", String(params.take))
      if (params.skip != null) p.set("skip", String(params.skip))
      return requestJson<SocialEvent[]>(`/social/events?${p.toString()}`)
    },
  })
}

export function useSetEventRsvp() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (args: { eventId: number; going: boolean; private?: boolean }) =>
      requestJson<{ my_rsvp: { status: string; private: boolean } | null }>(`/social/events/${args.eventId}/rsvp`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ going: args.going, private: args.private === true }),
      }),
    // Optimistic: reflect the RSVP toggle on the event card immediately (my_rsvp
    // + the visible attendee count) across every cached events list, since the
    // Social tab caches per-filter-params.
    onMutate: async (args) => {
      await queryClient.cancelQueries({ queryKey: ["social", "events"] })
      const snapshots = queryClient.getQueriesData<SocialEvent[]>({ queryKey: ["social", "events"] })
      queryClient.setQueriesData<SocialEvent[]>({ queryKey: ["social", "events"] }, (list) =>
        list?.map((ev) => {
          if (ev.id !== args.eventId) return ev
          const wasGoing = ev.my_rsvp?.status === "going"
          const delta = args.going && !wasGoing ? 1 : !args.going && wasGoing ? -1 : 0
          return {
            ...ev,
            my_rsvp: args.going ? { status: "going", private: args.private === true } : null,
            rsvp_total: ev.rsvp_total == null ? ev.rsvp_total : Math.max(0, ev.rsvp_total + delta),
          }
        }),
      )
      return { snapshots }
    },
    onError: (_e, _args, ctx) => {
      ctx?.snapshots?.forEach(([key, data]) => queryClient.setQueryData(key, data))
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["social", "events"] })
    },
  })
}

export interface OrgsParams {
  search?: string
  category?: string
  take?: number
  skip?: number
}

export function useOrgs(params: OrgsParams = {}, enabled = true) {
  return useQuery<Organization[]>({
    queryKey: QUERY_KEYS.orgs(params),
    enabled,
    staleTime: 10 * 60 * 1000,
    queryFn: () => {
      const p = new URLSearchParams()
      if (params.search) p.set("search", params.search)
      if (params.category) p.set("category", params.category)
      if (params.take != null) p.set("take", String(params.take))
      if (params.skip != null) p.set("skip", String(params.skip))
      const query = p.toString()
      return requestJson<Organization[]>(`/orgs${query ? `?${query}` : ""}`)
    },
  })
}
