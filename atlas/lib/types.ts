export type {
  Calendar,
  CalendarSection,
  CalendarSummary,
  WebregDiffEntry,
  WebregRefreshDiff,
  UnreadCourse,
  ScheduleMatchHow,
  TranscriptSyncPlan,
  ScheduleImagePreview,
  CompletedCourse,
  Course,
  CoreAudit,
  CourseRef,
  DegreeAuditTextSection,
  DegreePolicyPreview,
  DegreeProgramRule,
  DeclaredAudit,
  DeclaredDegree,
  DeclaredDegreeRole,
  CombinationWarning,
  CombinationEvaluation,
  CombinationProgramSummary,
  CombinationSharedCourse,
  CombinationOverlap,
  CombinationTotals,
  CombinationOverlapWarning,
  AddDegreeResult,
  GraduationDegree,
  GraduationProgress,
  GeneratedScheduleOption,
  GeneratedScheduleSection,
  GenerateSchedulesResponse,
  MeetingTime,
  Monitor,
  MonitorCreated,
  MonitorLookup,
  SectionAlternative,
  SectionAlternatives,
  OrgEvent,
  Organization,
  ParsedCourse,
  PlannerChoice,
  PlannerResult,
  RequirementGroup,
  Section,
  ScheduleConstraints,
  ScheduleBlockedWindow,
  ScheduleCourseConstraint,
  ScheduleCoursePriority,
  ScheduleModality,
  SemesterSelection,
  SkippedBucket,
  Stats,
  SocialEvent,
  SocialEventFriend,
  SocialEventRsvp,
  Subject,
  SubRequirement,
  Tab,
  Term,
  TermOption,
  TranscriptParseResponse,
  TranscriptTermFact,
  TransferCredit,
  User,
} from "@/atlas/types-pkg"

/** A CTA on a "What's new" entry. `action` is a named client behaviour, never free-form. */
export interface AnnouncementCta {
  label: string
  href: string
  action?: "open_change_degree"
}

/**
 * One row of the "What's new" changelog.
 *
 * The server owns the copy so the client cannot drift from it, and so a new
 * entry ships without a frontend deploy.
 */
export interface ChangelogEntry {
  key: string
  shippedAt: string
  title: string
  body: string
  cta?: AnnouncementCta
  seen: boolean
}

export interface Changelog {
  entries: ChangelogEntry[]
  /** How many entries this user has not acknowledged. Drives the Settings badge. */
  unseen: number
}
