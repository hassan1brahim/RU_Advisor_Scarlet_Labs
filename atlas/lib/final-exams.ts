type FinalExamBase = {
  raw: string
}

export type FinalExam = FinalExamBase & ({
  kind: "scheduled"
  start: Date
  end: Date
} | {
  kind: "arranged" | "project" | "multiple" | "none" | "unknown"
  start: Date | null
  end: Date | null
})

export type ScheduledFinal = Extract<FinalExam, { kind: "scheduled" }> & {
  code: string
  title: string
}

export type FinalExamWarning = {
  kind: "overlap" | "three_in_24_hours"
  codes: string[]
  message: string
}

const SCHEDULED_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s*-\s*(\d{3,4})\s*-\s*(\d{3,4})\s*(AM|PM)$/i

function clock(raw: string, meridiem: string): { hour: number; minute: number } | null {
  const value = raw.padStart(4, "0")
  let hour = Number(value.slice(0, 2))
  const minute = Number(value.slice(2))
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null
  if (meridiem.toUpperCase() === "AM") {
    if (hour === 12) hour = 0
  } else if (hour < 12) {
    hour += 12
  }
  return { hour, minute }
}

/** Parse only the exact WebReg value Atlas stores. Unknown text remains text;
 * it is never promoted into a date by guessing. */
export function parseFinalExam(value: string | null | undefined): FinalExam | null {
  const raw = value?.trim()
  if (!raw) return null
  const lower = raw.toLowerCase()
  if (lower === "no final exam") return { raw, kind: "none", start: null, end: null }
  if (lower === "by arrangement") return { raw, kind: "arranged", start: null, end: null }
  if (lower === "project/paper") return { raw, kind: "project", start: null, end: null }
  if (lower.startsWith("multiple exam times")) return { raw, kind: "multiple", start: null, end: null }

  const match = SCHEDULED_RE.exec(raw)
  if (!match) return { raw, kind: "unknown", start: null, end: null }
  const [, monthRaw, dayRaw, yearRaw, startRaw, endRaw, meridiem] = match
  const startClock = clock(startRaw, meridiem)
  const endClock = clock(endRaw, meridiem)
  if (!startClock || !endClock) return { raw, kind: "unknown", start: null, end: null }
  const year = Number(yearRaw)
  const month = Number(monthRaw) - 1
  const day = Number(dayRaw)
  const start = new Date(year, month, day, startClock.hour, startClock.minute)
  const end = new Date(year, month, day, endClock.hour, endClock.minute)
  const dateWasExact = start.getFullYear() === year && start.getMonth() === month && start.getDate() === day
  if (!dateWasExact || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return { raw, kind: "unknown", start: null, end: null }
  }
  return { raw, kind: "scheduled", start, end }
}

export function examCodeLabel(code: string | null | undefined): string | null {
  const normalized = code?.trim().toUpperCase()
  if (!normalized) return null
  if (["B", "D", "F", "G", "H", "I", "J", "L", "M", "Q"].includes(normalized)) return "Group/common exam"
  return ({
    A: "By arrangement",
    C: "Class-hour exam",
    O: "No exam",
    S: "Evening or Saturday course",
    T: "Online asynchronous exam",
    U: "Project or paper",
  } as Record<string, string>)[normalized] ?? null
}

export function finalExamWarnings(exams: ScheduledFinal[]): FinalExamWarning[] {
  const ordered = [...exams].sort((a, b) => a.start.getTime() - b.start.getTime())
  const warnings: FinalExamWarning[] = []
  for (let i = 0; i < ordered.length; i++) {
    for (let j = i + 1; j < ordered.length; j++) {
      if (ordered[j].start >= ordered[i].end) break
      warnings.push({
        kind: "overlap",
        codes: [ordered[i].code, ordered[j].code],
        message: `${ordered[i].code} and ${ordered[j].code} have overlapping final exams.`,
      })
    }
  }
  const dayMs = 24 * 60 * 60 * 1000
  for (let i = 0; i + 2 < ordered.length; i++) {
    const group = ordered.slice(i, i + 3)
    if (group[2].start.getTime() - group[0].start.getTime() <= dayMs) {
      warnings.push({
        kind: "three_in_24_hours",
        codes: group.map((exam) => exam.code),
        message: `${group.map((exam) => exam.code).join(", ")} place three finals within 24 hours. Contact your instructors or academic dean promptly.`,
      })
    }
  }
  return warnings
}
