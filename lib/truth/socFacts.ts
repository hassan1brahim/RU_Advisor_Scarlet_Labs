import "server-only";

import type { RawSocCourse } from "@/lib/soc/source";
import { lookupCourses } from "@/lib/tools/lookups";
import type { CourseFacts, FactsLookup } from "@/lib/truth/factCheck";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toFacts(course: RawSocCourse): CourseFacts {
  const sections = Array.isArray(course.sections) ? course.sections : [];
  return {
    code: text(course.courseString),
    credits: typeof course.credits === "number" ? course.credits : null,
    prerequisites: text(course.preReqNotes),
    indexes: sections.map((s) => text((s as { index?: unknown }).index)).filter(Boolean),
  };
}

/** Same lookup the search_courses tool gives the model, so both read identical data. */
export const socFacts: FactsLookup = async (term, shortCode) => {
  const result = await lookupCourses({ ...term, query: shortCode });
  if (result.status === "error") return { status: "error" };
  if (result.status === "not_imported") return { status: "not_imported" };
  const courses = result.data
    .map(toFacts)
    .filter((c) => c.code.split(":").slice(1).join(":") === shortCode);
  return { status: "ok", courses };
};
