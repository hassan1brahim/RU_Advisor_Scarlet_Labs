import "server-only";

import type { SocTerm } from "./term";

const SOC_COURSES_URL = "https://classes.rutgers.edu/soc/api/courses.json";

export type RawSocCourse = Record<string, unknown>;

export async function fetchSocCourses(term: SocTerm): Promise<RawSocCourse[]> {
  const url = new URL(SOC_COURSES_URL);
  url.searchParams.set("year", String(term.year));
  url.searchParams.set("term", term.term);
  url.searchParams.set("campus", term.campus);

  const response = await fetch(url, { cache: "no-store" });
  if (response.ok === false) {
    throw new Error(`Schedule of Classes returned HTTP ${response.status}.`);
  }

  const body: unknown = await response.json();
  if (Array.isArray(body) === false) {
    throw new Error("Schedule of Classes returned an unexpected response.");
  }

  return body as RawSocCourse[];
}
