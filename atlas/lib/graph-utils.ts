"use client"

/**
 * An OR-alternative (one prereq box) is satisfied when every AND-component has
 * at least one completed course. Each component is itself an OR-group of course
 * codes, so any completed code in a component meets that component. An empty
 * alternative is treated as not met (the "no prerequisites" case is handled
 * separately by the caller). Only completed courses count — not in-progress.
 */
export function isPrereqAltMet(alt: string[][], completedIds: Set<string>): boolean {
  return alt.length > 0 && alt.every((comp) => comp.some((code) => completedIds.has(code)))
}
