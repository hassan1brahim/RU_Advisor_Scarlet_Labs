// The one React Query key registry.
//
// Kept in its own module so every domain module can reach it without
// importing a sibling, which would make the split circular.
export const QUERY_KEYS = {
  stats: ["stats"] as const,
  completedCourses: ["completed-courses"] as const,
  transferCredits: ["transfer-credits"] as const,
  graduationDegrees: ["graduation-degrees"] as const,
  advisorConversationTurns: (id: number) => ["advisor-conversation-turns", id] as const,
  coreAudit: ["graduation-core"] as const,
  degreePlan: ["degree-plan"] as const,
  calendars: ["calendars"] as const,
  activeCalendar: ["calendars", "active"] as const,
}

