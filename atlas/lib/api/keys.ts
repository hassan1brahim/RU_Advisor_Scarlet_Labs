// The one React Query key registry.
//
// Kept in its own module so every domain module can reach it without
// importing a sibling, which would make the split circular.

import type { Term } from "../types"
import type { CoursesParams } from "./catalog"
import type { EventsParams, OrgsParams } from "./social"

export const QUERY_KEYS = {
  stats: ["stats"] as const,
  courses: (params: CoursesParams) => ["courses", params] as const,
  courseSubjects: (year: string, term: Term, campus: string) => ["course-subjects", year, term, campus] as const,
  offeredCourses: (year: string, term: Term, campus: string) => ["offered-courses", year, term, campus] as const,
  // Campus is part of the key, not a detail: the same course code exists on more
  // than one campus with different prerequisites.
  coursePrereqs: (subject: string, number: string, campus: string) =>
    ["course-prereqs", subject, number, campus] as const,
  completedCourses: ["completed-courses"] as const,
  transferCredits: ["transfer-credits"] as const,
  monitors: ["monitors"] as const,
  monitorPushStatus: ["monitor-push-status"] as const,
  monitorLookup: (indexNumber: string) => ["monitor-lookup", indexNumber] as const,
  sectionAlternatives: (indexNumber: number) => ["section-alternatives", indexNumber] as const,
  terms: (campus: string) => ["terms", campus] as const,
  graduationDegrees: ["graduation-degrees"] as const,
  advisorConversations: ["advisor-conversations"] as const,
  advisorConversationTurns: (id: number) => ["advisor-conversation-turns", id] as const,
  advisorQuota: ["advisor-quota"] as const,
  referral: ["referral"] as const,
  announcements: ["announcements"] as const,
  graduationProgress: (degreeId: string) => ["graduation-progress", degreeId] as const,
  degreePolicyPreview: (degreeId: string) => ["degree-policy-preview", degreeId] as const,
  myGraduationProgress: ["graduation-progress", "me"] as const,
  // Shares the ["graduation-progress"] prefix so the major-change invalidation in
  // useUpdateProfile refreshes the whole declared-degree stack too.
  myGraduationDegrees: ["graduation-progress", "my-degrees"] as const,
  coreAudit: ["graduation-core"] as const,
  degreePlan: ["degree-plan"] as const,
  degreePlanRecommendations: (year: string, term: Term, pace: number) =>
    ["degree-plan", "recommendations", year, term, pace] as const,
  calendars: ["calendars"] as const,
  activeCalendar: ["calendars", "active"] as const,
  socialFriends: ["social", "friends"] as const,
  socialRequests: ["social", "requests"] as const,
  availabilityBlocks: (year: string, term: Term) => ["social", "availability-blocks", year, term] as const,
  events: (params: EventsParams) => ["events", params] as const,
  socialEvents: (params: EventsParams) => ["social", "events", params] as const,
  orgs: (params: OrgsParams) => ["orgs", params] as const,
}

