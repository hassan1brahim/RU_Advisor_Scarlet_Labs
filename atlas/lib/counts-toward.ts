/** One open requirement a course would still count toward. */
export interface CountsTowardChip {
  key: string
  /** Short chip text, e.g. "Major: Core Requirements". */
  label: string
  /** Full program + requirement, for the tooltip. */
  detail: string
}

