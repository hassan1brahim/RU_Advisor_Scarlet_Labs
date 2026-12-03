import { parseSemester } from "@/atlas/lib/semester-rank";
import { currentTerm, termOrdinal } from "@/atlas/lib/terms";
import type { Term } from "@/atlas/lib/types";

interface PastedCourse {
  subject: string;
  number: string;
  grade?: string | null;
  semester?: string | null;
}

/**
 * In-progress courses from a term that hasn't started yet (e.g. Spring 2027 in December).
 * The Plan board leaves future columns to the plan, so these go in as planned courses.
 */
export function registeredFutureCourses(
  courses: PastedCourse[],
  now = new Date(),
): { subject: string; number: string; year: string; term: Term }[] {
  const today = currentTerm(now);
  const todayOrdinal = termOrdinal(today.year, today.term);
  const seen = new Set<string>();
  const out: { subject: string; number: string; year: string; term: Term }[] = [];
  for (const course of courses) {
    if (course.grade?.trim().toUpperCase() !== "IN PROGRESS") continue;
    const term = parseSemester(course.semester);
    if (!term || termOrdinal(term.year, term.term) <= todayOrdinal) continue;
    const key = `${course.subject}:${course.number}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ subject: course.subject, number: course.number, ...term });
  }
  return out;
}
