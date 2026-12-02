"use client"

export interface DnDegreeEntry {
  degree_id: number
  code: string
  name: string
  nodes_count: number
  edges_count: number
}

export interface GraphNode {
  id: string
  label: string
  title: string
  subject?: string
  number?: string
  isCore?: boolean
  isElective?: boolean
  isExternalPrereq?: boolean
  prereqGroups?: string[][][]  // [OR-alts[AND-components[OR-course-codes]]]
}

export interface GraphData {
  name: string
  nodes: GraphNode[]
  edges: { from: string; to: string }[]
  levels: string[][]
}

export interface PrereqEntry {
  id: string     // "198:344"
  label: string  // "CS344"
  title: string  // full title
}

export interface ApiPrereqData {
  subject: string
  number: string
  /** SIS campus the lookup was resolved against (NB / NK / CM). */
  campus: string
  title: string
  prereq_groups: string[][][]
}

export const SUBJECT_PREFIX: Record<string, string> = {
  // Sciences
  "198": "CS",    "640": "MATH",  "750": "PHYS",  "160": "CHEM",
  "119": "BIO",   "120": "BIO",   "332": "ECE",   "540": "ECE",
  "125": "BME",   "155": "CHE",   "460": "EPS",   "450": "EPS",
  "375": "ENV",   "216": "ECOL",  "115": "BIOCHEM","256": "EVOL",
  // Math & Stats
  "960": "STAT",  "136": "BZAN",
  // Social Sciences
  "220": "ECON",  "223": "ECON",  "790": "POLS",  "920": "SOC",
  "830": "PSYC",  "070": "ANTH",  "910": "SOWK",  "202": "CRIM",
  "170": "URBN",
  // Humanities & Languages
  "730": "PHIL",  "615": "LING",  "013": "ARAB",  "165": "CHIN",
  "940": "SPAN",  "195": "LIT",   "350": "ENGL",
  "082": "AH",    "081": "ART",   "701": "MUS",   "206": "DAN",
  // Health & Professional
  "832": "PH",    "833": "PP",    "501": "HA",    "190": "MED",
  // Business
  "010": "ACCT",  "011": "BUS",   "620": "MGMT",  "390": "FIN",
  "799": "SCM",   "533": "HR",
  // Engineering
  "650": "MAE",   "635": "MSE",   "180": "CAD",
  // Education
  "300": "EDUC",  "251": "EDUC",
  // Writing & Communication
  "355": "WRIT",  "567": "WRT",   "189": "COMM",
  // Other
  "090": "SAS",   "137": "ETH",   "185": "COGN",
}

export function toShortId(fullCode: string): string {
  const parts = fullCode.split(":")
  if (parts.length !== 3) return fullCode
  return `${parts[1]}:${parts[2]}`
}

export function makeLabel(subject: string, number: string): string {
  const prefix = SUBJECT_PREFIX[subject] ?? subject.replace(/^0+/, "")
  return `${prefix}${number}`
}

export function normalizeDnGraph(raw: any): GraphData {
  const nodes: GraphNode[] = (raw?.nodes ?? []).map((n: any) => ({
    id: toShortId(n.id),
    label: makeLabel(n.subject ?? "", n.number ?? n.label),
    title: n.title ?? "",
    subject: n.subject,
    number: n.number,
    isCore: !!n.is_core,
    isElective: !!n.is_elective,
    isExternalPrereq: !!n.is_external_prereq,
    prereqGroups: Array.isArray(n.prereq_groups)
      ? n.prereq_groups.map((alt: string[][]) =>
          alt.map((comp: string[]) => comp.map((code: string) => toShortId(code)))
        )
      : undefined,
  }))
  const edges = (raw?.edges ?? []).map((e: any) => ({ from: toShortId(e.from), to: toShortId(e.to) }))
  const levels = (raw?.levels ?? []).map((lvl: string[]) => lvl.map((id) => toShortId(id)))
  return { name: "DN Generated", nodes, edges, levels }
}

export function computeLevels(nodeIds: string[], edges: { from: string; to: string }[]): string[][] {
  const indeg = new Map<string, number>()
  const children = new Map<string, string[]>()
  const parents = new Map<string, string[]>()
  for (const id of nodeIds) {
    indeg.set(id, 0)
    children.set(id, [])
    parents.set(id, [])
  }
  for (const e of edges) {
    if (!indeg.has(e.from) || !indeg.has(e.to)) continue
    children.get(e.from)!.push(e.to)
    parents.get(e.to)!.push(e.from)
    indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1)
  }
  const q: string[] = []
  for (const id of nodeIds) {
    if ((indeg.get(id) ?? 0) === 0) q.push(id)
  }
  const topo: string[] = []
  for (let i = 0; i < q.length; i += 1) {
    const cur = q[i]
    topo.push(cur)
    for (const nxt of children.get(cur) ?? []) {
      const val = (indeg.get(nxt) ?? 0) - 1
      indeg.set(nxt, val)
      if (val === 0) q.push(nxt)
    }
  }
  const topoSet = new Set(topo)
  for (const id of nodeIds) {
    if (!topoSet.has(id)) topo.push(id)
  }
  const level = new Map<string, number>()
  for (const id of nodeIds) level.set(id, 0)
  for (const id of topo) {
    const ps = parents.get(id) ?? []
    if (ps.length > 0) level.set(id, Math.max(...ps.map((p) => (level.get(p) ?? 0) + 1)))
  }
  const maxLevel = Math.max(...Array.from(level.values()), 0)
  const buckets = Array.from({ length: maxLevel + 1 }, () => [] as string[])
  for (const id of nodeIds) {
    buckets[level.get(id) ?? 0].push(id)
  }
  for (const b of buckets) b.sort()
  return buckets
}

export function getTransitivelyConnected(id: string, incomingEdges: Map<string, string[]>, outgoingEdges: Map<string, string[]>): Set<string> {
  const result = new Set<string>()

  // BFS upward — all ancestors (prerequisites)
  const upQueue = [id]
  for (let i = 0; i < upQueue.length; i += 1) {
    const cur = upQueue[i]
    for (const parent of incomingEdges.get(cur) ?? []) {
      if (!result.has(parent)) {
        result.add(parent)
        upQueue.push(parent)
      }
    }
  }

  // BFS downward — all descendants (courses unlocked by this)
  const downQueue = [id]
  for (let i = 0; i < downQueue.length; i += 1) {
    const cur = downQueue[i]
    for (const child of outgoingEdges.get(cur) ?? []) {
      if (!result.has(child)) {
        result.add(child)
        downQueue.push(child)
      }
    }
  }

  return result
}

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
