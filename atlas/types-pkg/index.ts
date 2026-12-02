export type Term = "spring" | "summer" | "fall" | "winter"

export interface SemesterSelection {
  year: string
  term: Term
  campus: string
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
   * the schedule on it predates add/drop.
   *
   * Optional on purpose. A response cached before this field existed will not
   * carry it, and absent has to read as "no reason to think it is stale" —
   * otherwise every persisted calendar would prompt a re-link on upgrade.
   */
  predates_term_start?: boolean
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

interface GeneratedScheduleSection extends CalendarSection {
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
  // label a major without loading the whole degree catalog. Null for a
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
