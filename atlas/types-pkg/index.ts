export type Term = "spring" | "summer" | "fall" | "winter"

export interface SemesterSelection {
  year: string
  term: Term
  campus: string
}

export interface Subject {
  code: string
  description: string
}

export interface Stats {
  courses: number
  sections: number
  professors: number
  open_sections: number
  /** Coverage metrics, so the landing chip's claims can be monitored. */
  rated_professors: number
  linked_sections: number
}

export interface MeetingTime {
  day: string
  start: number
  end: number
  mode: string
  /** Campus label (e.g. "Busch"), building code + room (e.g. "HLL", "254").
   * Nullable — older synced rows predate these and TBA meetings have no room. */
  campus?: string | null
  building?: string | null
  room?: string | null
}

export interface Section {
  index_number: number
  section_number: string
  instructor: string | null
  is_open: boolean
  meeting_days: string | null
  start_time: number | null
  end_time: number | null
  meeting_times: MeetingTime[]
  /** "in_person" | "hybrid" | "online", or null when no meeting has a location. */
  delivery_mode: string | null
  /** De-duplicated campus labels the section meets on, e.g. ["Busch","Online"]. */
  campuses: string[]
  section_type?: string | null
  final_exam?: string | null
  exam_code?: string | null
  special_permission?: string | null
  open_to_text?: string | null
  section_notes?: string | null
  /** Last successful WebReg observation for this section. */
  last_checked?: string | null
  rating: number | null
  difficulty: number | null
  would_take_again: number | null
  num_ratings: number | null
  top_tags: string[]
  prof_full_name: string | null
  sirs_score: number | null
  sirs_quality: number | null
  sirs_responses: number | null
}

export interface Course {
  id: number
  subject: string
  number: string
  year: string
  term: Term
  campus: string
  title: string
  expanded_title?: string | null
  credits: string | null
  prerequisites: string | null
  level?: string | null
  core_codes?: string[]
  /**
   * Whether the signed-in user has cleared this course's prerequisites, computed
   * server-side from their completed courses. `null` when signed out (or the
   * course has no prerequisites) — the UI only shows a met/unmet chip otherwise.
   */
  prereqs_met?: boolean | null
  course_description?: string | null
  /** Official department-managed destination supplied by Rutgers SOC. */
  synopsis_url?: string | null
  /** Free-text registration notes from WebReg (coreqs, lab pairings, etc.). */
  course_notes?: string | null
  /** Subject-wide notes ("Subject 198 Notes: …"), shared across the subject. */
  subject_notes?: string | null
  /** Qualitative, coverage-gated seat availability signal for this term. */
  demand_band?: "fills_fast" | "usually_open" | "absent"
  sections: Section[]
}

// A course placed on a calendar. Meeting times are hydrated client-side from
// /courses/by-codes (matched by index) — not stored here.
export interface CalendarSection {
  subject: string
  number: string
  index: number
  section: string | null
  title: string | null
  credits: string | null
  added_by: "user" | "ai"
  note?: string | null
}

// A saved, named schedule (one term). Stored as a SavedPlan row server-side.
export interface Calendar {
  id: number
  name: string | null
  year: string
  term: Term
  campus: string
  sections: CalendarSection[]
  created_at: string
  kind?: "draft" | null
  can_revert?: boolean
  /**
   * Saved before this term's first day of classes, which has since passed, so
   * the schedule on it predates add/drop (#757).
   *
   * Optional on purpose. A response cached before this field existed will not
   * carry it, and absent has to read as "no reason to think it is stale" —
   * otherwise every persisted calendar would prompt a re-link on upgrade.
   */
  predates_term_start?: boolean
}

/** One course a WebReg refresh would add, drop, or move to another section. */
export interface WebregDiffEntry {
  subject: string
  number: string
  title: string | null
  index: number
  section: string | null
  /** Set only on `changed`: what the calendar held before the refresh. */
  from_index?: number
  from_section?: string | null
}

/** What re-linking a calendar to WebReg would change, shown before it happens. */
export interface WebregRefreshDiff {
  added: WebregDiffEntry[]
  removed: WebregDiffEntry[]
  changed: WebregDiffEntry[]
  unchanged: number
  unresolved: { subject: string; number: string; index: number }[]
}

/** A course a schedule screenshot showed that we could not safely place. */
export interface UnreadCourse {
  /** What was printed, so the student can see what we struggled with. */
  printed: string
  reason: "unreadable_code" | "not_offered" | "ambiguous"
  /** Section numbers we could not choose between, for `ambiguous`. */
  options: string[]
}

/** How a course read off an image was matched to the catalog. */
export type ScheduleMatchHow = "index" | "section" | "only_section" | "meeting_time" | "instructor"

/**
 * What a screenshot would do to the transcript's in-progress rows for a term.
 *
 * Scoped to in-progress deliberately. A screenshot is evidence of what a
 * student is sitting in now, so it may add, drop or re-section one of these
 * rows and may do nothing else: graded history, transfer credits and other
 * terms are never candidates.
 */
export interface TranscriptSyncPlan {
  semester: string
  added: { subject: string; number: string; title: string | null; section: string | null }[]
  removed: { subject: string; number: string; title: string | null; section: string | null }[]
  sectionChanged: {
    subject: string
    number: string
    title: string | null
    from: string | null
    to: string | null
  }[]
  /**
   * On the schedule, but deliberately not written to the transcript.
   *
   * `completed_courses` is unique on (user, subject, number) and resolves
   * retakes by best-grade policy, so a course the student already has a row
   * for has no second row to create, and overwriting the existing one would
   * mean a screenshot editing an earned grade.
   */
  blocked: { subject: string; number: string; reason: "already_recorded" }[]
  unchanged: number
}

/** Everything a schedule screenshot would change, calendar and transcript. */
export interface ScheduleImagePreview {
  /** Hand back to apply. One extraction, confirmed once, one vision call. */
  extraction_id: string
  /** This preview reused a recent extraction rather than re-reading the image. */
  reused: boolean
  /**
   * This refresh would remove most of the calendar. Not refused, because a
   * student really can drop most of a schedule, but the client must take a
   * second confirmation rather than treating it as routine.
   */
  suspicious_removal: boolean
  /**
   * The image named a different year than this calendar. Reported rather than
   * refused: a part-cropped year header reliably reads as a wrong but plausible
   * year, so this asks for a confirmation instead of rejecting the upload.
   * The year actually read is in `detected.year`.
   */
  year_mismatch: boolean
  diff: WebregRefreshDiff
  transcript: TranscriptSyncPlan
  unread: UnreadCourse[]
  matched: { subject: string; number: string; section: string | null; how: ScheduleMatchHow }[]
  detected: { term: string | null; year: string | null }
}

export interface CalendarSummary {
  id: number
  name: string | null
  year: string
  term: Term
  campus: string
  count: number
  is_active: boolean
}

export type ScheduleCoursePriority = "required" | "preferred" | "optional"
export type ScheduleModality = "in_person" | "hybrid" | "online"

export interface ScheduleBlockedWindow {
  day: string
  start_minute: number
  end_minute: number
  label?: string
}

export interface ScheduleCourseConstraint {
  code: string
  priority: ScheduleCoursePriority
  monitor_closed?: boolean
  /**
   * Pin this course to one exact WebReg section index. The scheduler then has
   * no choice to make for it, which collapses the search and lets the student
   * lock a section they already hold while the rest is built around it.
   */
  index?: number | null
}

/** Shared form/AI contract. Both entry points call the same generation seam. */
export interface ScheduleConstraints {
  year: string
  term: Term
  campus: string
  courses: ScheduleCourseConstraint[]
  min_credits: number
  max_credits: number
  min_start_time?: number | null
  max_end_time?: number | null
  days_off?: string[]
  blocked_windows?: ScheduleBlockedWindow[]
  modalities?: ScheduleModality[]
  avoid_professors?: string[]
  preferred_campus?: string | null
  max_gap_minutes?: number | null
  max_campus_changes_per_day?: number | null
}

export interface GeneratedScheduleSection extends CalendarSection {
  instructor: string | null
  days: string
  time: string
  is_open: boolean
  /**
   * The instructor evidence the ranker actually scored on. The server has always
   * serialised these (`serialiseChosen`); the type simply never admitted them,
   * so the client could only show the opaque weighted sub-score ("Professor
   * 13.3") and never the 4.2 that produced it. `null` where RMP has no match —
   * unrated is not the same as bad, and neither the score nor the UI treats it so.
   */
  rating?: number | null
  difficulty?: number | null
  num_ratings?: number | null
  top_tags?: string[]
}

export interface GeneratedScheduleOption {
  archetype: string
  score: number
  total_credits: number
  campuses: string[]
  days: string[]
  breakdown: {
    professor: number
    time: number
    campus: number
    gaps: number
    days: number
    seats: number
    efficiency: number
    notes: string[]
  }
  sections: GeneratedScheduleSection[]
}

export interface GenerateSchedulesResponse {
  schedules: GeneratedScheduleOption[]
  unplaceable: { code: string; reason: string }[]
  relaxed: string[]
  truncated: boolean
  /**
   * Set when the requested courses cannot add up to the credit floor even if
   * every one is placed. A whole-request outcome, not a per-course fault:
   * render this instead of the unplaceable list. Optional so a client built
   * against an older server tolerates its absence.
   */
  credit_shortfall?: { attainable: number; min: number } | null
}

export interface User {
  id: number
  email: string
  name: string | null
  picture: string | null
  major: string | null
  // The selected degree's full DN name, resolved server-side so the app can
  // label a major without loading the whole degree catalog (#560). Null for a
  // legacy short-code major, or when the id resolves to no degree. Optional
  // because a session cached by an older build won't carry it.
  majorName?: string | null
  homeCampus: string | null
  gradYear: string | null
  emailVerified: boolean
  hideScheduleFromFriends: boolean
  hideClassLocations: boolean
  // The semester the user last selected; restored as their default on next
  // sign-in. Null for users who haven't changed it yet.
  lastTerm: Term | null
  lastYear: string | null
  // Furthest step reached in the onboarding tour (resume point) and whether
  // the tour has been completed (auto-open gate).
  onboardingStep: number
  // Reached the tour's Done step. The completion metric, and only that.
  onboardingCompleted: boolean
  // Closed the tour early. Suppresses auto-open without claiming completion,
  // so an abandoner stays resumable and stays counted as not-completed.
  onboardingDismissed?: boolean
  // The one-time feature notice this user still needs to see, or null when
  // there is nothing to announce. The SERVER decides eligibility (who, and
  // whether they've already dismissed it); the client only maps the key to
  // copy. Optional because a session cached by an older build won't carry it.
  announcement?: string | null
  // Operator (ADMIN_EMAILS) — gates the admin panel link + page client-side.
  isAdmin: boolean
  // Entitlement tier, derived server-side from active Pro grants. Drives
  // upgrade/Pro surfaces only; every gate is re-enforced on the server.
  plan: "free" | "pro"
  // ISO expiry of a demo-code account; null for real students. Optional
  // because a session cached by an older build won't carry it.
  demoExpiresAt?: string | null
  /** Set when a signed-out visitor is browsing a shared sample student ("cs"...). */
  sample?: string | null
}

export interface CompletedCourse {
  id?: number
  subject: string
  number: string
  /** Offering unit from the transcript -- the "01" in 01:198:214. Null for
   * rows imported before it was stored, and for courses added by hand.
   * Prerequisite matching treats a null unit as "no opinion" rather than
   * guessing a campus. */
  offering_unit?: string | null
  /** The RUTGERS course title. On a transfer row DN supplies the sending
   * school's title instead, so this is filled from the catalog and the original
   * moves to `transferred_as`. */
  course_name: string | null
  /** The title this course carried at the school it transferred from, when it
   * differs from the Rutgers one. Null for anything taken in residence. */
  transferred_as?: string | null
  grade: string | null
  semester?: string | null
  counts_toward_audit?: boolean | null
  /** Parsed from the transcript's Credits column at import time; null for
   * rows imported before this existed or added manually without one. */
  credits?: number | null
  section?: string | null
  pr_flag?: string | null
  /** Evidence state for this academic-record row. `assumed` is temporary and
   * may satisfy prerequisites, but never graduation requirements. */
  provenance?: CourseProvenance
  assumption_expires_at?: string | null
}

export type CourseProvenance =
  | "transcript_verified"
  | "student_added"
  | "assumed"
  | "transfer_pending"
  /** Read from an uploaded schedule screenshot. */
  | "schedule_image"

export interface ParsedCourse {
  subject: string
  number: string
  /** Offering unit as written on the transcript ("01"), null if unreadable. */
  offering_unit: string | null
  course_name: string | null
  grade: string
  semester: string | null
  credits: number | null
  status: "completed" | "in_progress"
  counts_toward_audit: boolean | null
  section?: string | null
  pr_flag?: string | null
  external_institution?: string | null
}

export interface SkippedBucket {
  semester: string | null
  code: string
  course_name: string | null
  credits: number | null
  external_institution?: string | null
}

export interface TranscriptTermFact {
  semester: string
  school: string | null
  major: string | null
  minor: string | null
  class_standing: string | null
}

export interface TranscriptParseResponse {
  courses: ParsedCourse[]
  skipped_buckets: SkippedBucket[]
  unparsed: string[]
  term_facts?: TranscriptTermFact[]
}

export interface TransferCredit {
  id: number
  transfer_code: string
  external_institution: string | null
  external_course_code: string | null
  external_course_title: string | null
  credits: number | null
  semester: string | null
  equivalent_subject: string | null
  equivalent_number: string | null
  status: "unmapped" | "user_provisional" | "transcript_verified"
  evidence_source: "personal" | "njtransfer" | "department" | "transcript" | null
  source_url: string | null
  use_in_planning: boolean
  /** The saved course this credit counts through; null for generic credit (TR:T01:EC etc.). */
  completed_course_id: number | null
}

export interface Monitor {
  index_number: number
  course_code: string
  course_title: string | null
  section_number: string
  year: string
  term: Term
  campus: string
  instructor: string
  email: string | null
  created_at: string | null
  is_open: boolean
  meeting_times: MeetingTime[]
  campuses: string[]
}

/** POST /monitors response: a Monitor plus already-open registration context. */
export interface MonitorCreated extends Monitor {
  /** True when the section was already open at add time. */
  open_now: boolean
  webreg_link: string
}

/** GET /monitors/:index/alternatives: another open section of a watched course that fits the student's calendar. */
export interface SectionAlternative {
  index_number: number
  section_number: string
  instructor: string
  meeting_times: MeetingTime[]
  campuses: string[]
  /** Why it ranks where it does, e.g. "Same professor", "40 min later". */
  reasons: string[]
}

export interface SectionAlternatives {
  alternatives: SectionAlternative[]
  /** False when the student has no calendar for the term, so conflicts weren't checked. */
  checked_calendar: boolean
}

export interface MonitorLookup {
  index_number: number
  course_code: string
  section_number: string
  year: string
  term: Term
  campus: string
  instructor: string
  meeting_days: string | null
  start_time: number | null
  end_time: number | null
}

export interface Organization {
  id: number
  website_key: string
  name: string
  short_name: string | null
  summary: string | null
  description: string | null
  category_names: string[]
  status: string | null
  visibility: string | null
  profile_picture: string | null
  email: string | null
  website: string | null
  instagram: string | null
  primary_contact: string | null
  last_updated: string | null
}

export interface OrgEvent {
  id: number
  org_id: number | null
  org_name: string | null
  org_website_key?: string | null
  name: string
  description: string | null
  location: string | null
  starts_on: string
  ends_on: string
  theme: string | null
  category_names: string[]
  image_url: string | null
  rsvp_total: number | null
  latitude: number | null
  longitude: number | null
  status: string | null
  visibility: string | null
  last_updated: string | null
}

export interface SocialEventRsvp {
  status: string
  private: boolean
}

export interface SocialEventFriend {
  id: number
  email: string
  name: string | null
  picture: string | null
}

export interface SocialEvent extends OrgEvent {
  my_rsvp: SocialEventRsvp | null
  friends_going: SocialEventFriend[]
  friends_going_count: number
}

export interface PlanRequest {
  prompt: string
  year: string
  term: Term
  campus: string
  min_start_time?: number | null
  include_grad?: boolean
  max_courses?: number
  locked_indices?: number[]
}

export interface PlannerChoice {
  subject: string
  number: string
  title: string
  credits: string | null
  section: string
  index: number
  instructor: string | null
  days: string
  time: string
  rating: number | null
  difficulty: number | null
  num_ratings: number | null
  top_tags: string[]
}

export interface PlannerResult {
  plan_text: string
  conflict_warning: string
  shortfall_note?: string
  chosen: PlannerChoice[]
}

export type Tab = "planner" | "courses" | "transcript" | "monitor" | "roadmap" | "graduation" | "social"

export interface TermOption {
  year: string
  term: Term
  campus: string
  label: string
  is_current: boolean
}

export interface GraduationDegree {
  id: string
  name: string
  degree_code: string
  source: string | null
  has_requirements: boolean
  req_groups: number
  /**
   * Canonical campus code ("NB" | "NWK" | "CAM"), or null when the Degree
   * Navigator name and degree code identify none. The catalog spans all three
   * campuses, so a picker that ignores this makes a Newark student scroll 484
   * New Brunswick programs to reach one of their 223.
   */
  campus?: string | null
}

export interface DegreeAuditTextSection {
  kind: "requirement" | "condition"
  id: string
  title: string
  lines: string[]
}

export interface DegreeProgramRule {
  id: string
  kind: "combination_prohibited" | "overlap_prohibited" | "overlap_limited" | "overlap_allowed" | "overlap_policy"
  scope: "cross_program" | "within_program" | "unspecified"
  text: string
  source_section_id: string | null
  source_section_title: string
  source_section_kind: string
  applies_to: string[]
  manual_monitoring: boolean
  max_shared_courses?: number
  max_shared_credits?: number
  max_shared_percent?: number
  min_distinct_courses?: number
  min_additional_credits?: number
}

export interface DegreePolicyPreview {
  degree_id: string
  degree_name: string
  source: string | null
  program_rules: DegreeProgramRule[]
  audit_text: {
    subject_line: string | null
    sections: DegreeAuditTextSection[]
    reuse_lines: string[]
  }
}

export interface CourseRef {
  code: string
  title: string | null
}

export interface SubRequirement {
  id: string
  /** Legacy label, prefixed with the parent requirement's title. Prefer
   * `set_label`, which carries the set's own name without the repetition. */
  title: string
  /** The set's OWN name, or null when DN did not name it. Absent from an audit
   * served before this field existed, which is why null and undefined differ. */
  set_label?: string | null
  description: string
  learning_goal?: string | null
  courses_needed: number | null
  credits_needed: number | null
  /** The unit `progress_earned`/`progress_needed` are counted in. */
  unit?: 'course' | 'credit'
  pool: CourseRef[]
  /** Core audit only: Core codes (uppercase) a course can carry to count here.
   * The Core `pool` is a capped sample, so match on these instead. */
  match_codes?: string[]
  /** `pool.length`, so a truncated pool can still report its real size. */
  pool_total?: number
  /**
   * Where the pool came from, which decides how much to trust it:
   * `dn_explicit` DN listed these courses inline (authoritative);
   * `dn_category` expanded from a DN category (partial iff `pool_incomplete`);
   * `dn_partial` an inline list too short to cover its own `n`;
   * `scarletsync` matched by title from ScarletSync;
   * `unknown` nothing resolved.
   */
  pool_source?: 'dn_explicit' | 'dn_category' | 'dn_partial' | 'scarletsync' | 'unknown'
  /** The pool may be missing members. NOT set merely because a name was opaque. */
  pool_incomplete?: boolean
  /** Courses already EARNED toward this requirement. */
  fulfilled_by: CourseRef[]
  /** Courses in progress that count toward it, in BOTH audits. Kept out of
   * `fulfilled_by` so `is_satisfied` keeps meaning earned.
   *
   * May be empty on a requirement that `will_be_satisfied`: in the Core audit a
   * goal can complete because an in-progress course frees the course that was
   * covering its paired goal, not because it takes a new one itself. */
  in_progress_by?: CourseRef[]
  /**
   * Courses in this pool the student has already EARNED but that are not being
   * counted here: allocated to another requirement, or this is an unchosen
   * branch of a choice. Listed so the audit never presents a course already on
   * the transcript as something still to take.
   */
  already_earned?: CourseRef[]
  is_satisfied: boolean
  /** True once in-progress courses are counted (Degree Navigator's "In
   * Progress or Planned — will be fulfilled"). Always >= `is_satisfied`. */
  will_be_satisfied?: boolean
  progress_earned: number
  progress_needed: number
  progress_fraction: number
}

/**
 * DN's nesting, preserved. `sub_requirements` is the flattened leaf list and
 * cannot express a set of sets, so 162 requirements across the catalog lost
 * their shape on the way out. The tree references leaves by id rather than
 * repeating them: a pool can run to hundreds of courses.
 */
export type RequirementTreeNode =
  | {
      kind: 'set'
      /** Matches a `SubRequirement.id` in the same group's flat list. */
      id: string
      /**
       * Subset constraints scoped to this set ("at least 1 Mathematical
       * Analysis course"). Carved out of the parent's demand, never added to
       * it. Inline because they appear nowhere in the flat list.
       */
      floors?: SubRequirement[]
    }
  | {
      kind: 'group'
      /** How many children must be satisfied: 1 = any, `total` = all, else M of N. */
      required: number
      total: number
      label?: string | null
      is_satisfied: boolean
      will_be_satisfied?: boolean
      children: RequirementTreeNode[]
    }

export interface RequirementGroup {
  id: string
  title: string
  logic: string
  sub_requirements: SubRequirement[]
  /** DN's nesting for this requirement. Leaves point into `sub_requirements`. */
  tree?: RequirementTreeNode
  satisfied_sub: number
  /** satisfied_sub once in-progress courses are counted. */
  projected_sub?: number
  total_sub: number
  /** Number of subrequirements needed; differs from total_sub for M-of-N groups. */
  required_sub?: number
  is_satisfied: boolean
  will_be_satisfied?: boolean
  progress_fraction: number
  /** Server-computed projected progress; required for nested M-of-N expressions. */
  projected_fraction?: number
  /** DN-compatible amount still needed in this requirement's declared unit. */
  remaining_needed?: number
}

export interface GraduationProgress {
  degree_name: string
  degree_id: string
  source: string | null
  /** DN's own axis: top-level requirements, NOT the nested sets beneath them. */
  total_requirements: number
  satisfied_requirements: number
  /** satisfied_requirements once in-progress courses are counted. */
  projected_requirements?: number
  /** The nested axis: course sets across all requirements. Not the headline. */
  total_sub_requirements?: number
  satisfied_sub_requirements?: number
  projected_sub_requirements?: number
  earned_credits: number
  total_credits_required: number | null
  progress_fraction: number
  /** Where the audit lands once every in-progress (and, on the Plan, planned) course is passed. */
  projected_fraction?: number
  groups: RequirementGroup[]
}

/** Whether a declared degree is the student's primary major (from
 *  `User.major`) or an extra major/minor (a `UserDegree` row). */
export type DeclaredDegreeRole = "primary_major" | "major" | "minor"

/** One audit in the Graduation tab's default stack: the degree's role plus its
 *  full progress. Ordered primary_major, then majors, then minors. */
export interface DeclaredAudit {
  role: DeclaredDegreeRole
  progress: GraduationProgress
}

/** An extra major/minor the student has declared (settings list shape). The
 *  primary major is NOT a DeclaredDegree — it lives on the profile as `major`. */
export interface DeclaredDegree {
  degree_id: string
  name: string
  kind: "major" | "minor"
}

/** Degree Navigator's prohibited-combination wording for a program the student
 *  just added alongside a conflicting one. Informational, never blocking. */
export interface CombinationWarning {
  text: string
  source: string
}

/** POST /graduation/my-degrees response. `warning` is present (add still
 *  succeeds) when DN says the added program may not be held with an
 *  already-declared one. */
export interface AddDegreeResult {
  ok: true
  warning?: CombinationWarning
}

/** One program in a cross-program comparison: its audit reduced to what still
 *  remains. */
export interface CombinationProgramSummary {
  degree_id: string
  degree_name: string
  source: string | null
  total_requirements: number
  satisfied_requirements: number
  projected_requirements: number
  remaining_requirements: number
  earned_credits: number
  total_credits_required: number | null
  remaining_credits: number | null
  projected_complete: boolean
  used_course_codes: string[]
}

/** A course the transcript counts toward two or more of the compared programs. */
export interface CombinationSharedCourse {
  code: string
  title: string | null
  counts_toward: string[]
}

/** A resolved Degree Navigator overlap cap: how many courses/credits may count
 *  toward the listed programs together, and how far the transcript is over it. */
export interface CombinationOverlap {
  programs: string[]
  scope: "pairwise" | "family" | "aggregate"
  unit: "course" | "credit"
  cap: number
  shared_used: number
  excess: number
  over_cap: boolean
  text: string
  courses: string[]
  counterpart_inferred_by_role: boolean
  dn_self_monitored: boolean
}

/** Bounded planning totals for the whole combination. */
export interface CombinationTotals {
  remaining_credits_min: number | null
  remaining_credits_max: number | null
  estimated_semesters: number | null
  credits_per_semester_assumed: number
}

/** A prohibited-combination warning tied to the two programs it concerns. */
export interface CombinationOverlapWarning {
  text: string
  programs: number[]
}

/** POST /graduation/evaluate-combination response: a deterministic comparison of
 *  holding the given programs together on the student's transcript. */
export interface CombinationEvaluation {
  programs: CombinationProgramSummary[]
  shared_courses: CombinationSharedCourse[]
  overlaps: CombinationOverlap[]
  totals: CombinationTotals
  warnings: CombinationOverlapWarning[]
}

export interface CoreAudit {
  core_available: boolean
  core_ruleset_id: string | null
  core_name: string | null
  core_school: string | null
  groups: RequirementGroup[]
  total_requirements: number
  satisfied_requirements: number
  /** satisfied_requirements once in-progress courses are counted. */
  projected_requirements?: number
  progress_fraction: number
  unverifiable: CourseRef[]
  disclaimer: string
}
