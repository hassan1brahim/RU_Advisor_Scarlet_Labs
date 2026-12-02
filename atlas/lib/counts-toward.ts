import type { CoreAudit, DeclaredAudit, RequirementGroup, SubRequirement } from "@/atlas/lib/types"

/** One open requirement a course would still count toward. */
export interface CountsTowardChip {
  key: string
  /** Short chip text, e.g. "Major: Core Requirements". */
  label: string
  /** Full program + requirement, for the tooltip. */
  detail: string
}

type Matcher = (course: { subject: string; number: string; core_codes?: string[] }) => CountsTowardChip[]

const ROLE_LABEL: Record<DeclaredAudit["role"], string> = {
  primary_major: "Major",
  major: "Major",
  minor: "Minor",
}

function refCodes(sub: SubRequirement): Set<string> {
  return new Set([...sub.fulfilled_by, ...(sub.in_progress_by ?? []), ...(sub.already_earned ?? [])].map((r) => r.code))
}

// A requirement is still open only if courses in progress won't close it either.
function open(item: { is_satisfied: boolean; will_be_satisfied?: boolean }): boolean {
  return !item.is_satisfied && !(item.will_be_satisfied ?? false)
}

interface Entry {
  chip: CountsTowardChip
  matches: (code: string, coreCodes: Set<string>) => boolean
}

function entriesFor(prefix: string, program: string, keyBase: string, groups: RequirementGroup[], useCoreCodes: boolean): Entry[] {
  const out: Entry[] = []
  for (const group of groups) {
    if (!open(group)) continue
    const subs = group.sub_requirements.filter(open)
    if (subs.length === 0) continue
    const taken = subs.map(refCodes)
    const pools = subs.map((s) => new Set(s.pool.map((r) => r.code)))
    const codeSets = subs.map((s) => new Set((s.match_codes ?? []).map((c) => c.toUpperCase())))
    out.push({
      chip: { key: `${keyBase}:${group.id}`, label: `${prefix}: ${group.title}`, detail: `${program} › ${group.title}` },
      matches: (code, coreCodes) =>
        subs.some((_, i) => {
          if (taken[i].has(code)) return false
          if (pools[i].has(code)) return true
          return useCoreCodes && [...coreCodes].some((c) => codeSets[i].has(c))
        }),
    })
  }
  return out
}

/**
 * Builds a lookup from a course to the student's still-open requirements it
 * would count toward, across declared majors/minors and school Core. Pure:
 * every input comes from audits the Graduation tab already loads.
 */
export function buildCountsToward(audits: DeclaredAudit[] | undefined, core: CoreAudit | undefined): Matcher {
  const entries: Entry[] = []
  for (const audit of audits ?? []) {
    const p = audit.progress
    entries.push(...entriesFor(ROLE_LABEL[audit.role], p.degree_name, `deg${p.degree_id}`, p.groups, false))
  }
  if (core?.core_available) {
    entries.push(...entriesFor("Core", core.core_name ?? "Core", `core${core.core_ruleset_id ?? ""}`, core.groups, true))
  }
  if (entries.length === 0) return () => []
  return (course) => {
    const code = `${course.subject}:${course.number}`
    const coreCodes = new Set((course.core_codes ?? []).map((c) => c.toUpperCase()))
    return entries.filter((e) => e.matches(code, coreCodes)).map((e) => e.chip)
  }
}
