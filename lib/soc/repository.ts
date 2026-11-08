import "server-only";

import { database } from "@/lib/db";

import type { RawSocCourse } from "./source";
import type { SocTerm } from "./term";

// Deletes old db, unpacks incoming json, inserts new db, returns count of inserted rows
export async function replaceStoredCourses(
  term: SocTerm,
  courses: RawSocCourse[],
): Promise<number> {
  const result = await database().query<{ imported: string }>(
    `
      WITH removed AS (
        DELETE FROM soc_courses
        WHERE year = $1 AND term = $2 AND campus = $3
      ),
      inserted AS (
        INSERT INTO soc_courses (
          year, term, campus, course_code, subject, course_number,
          title, expanded_title, payload
        )
        SELECT
          $1, $2, $3,
          course ->> 'courseString',
          course ->> 'subject',
          course ->> 'courseNumber',
          course ->> 'title',
          course ->> 'expandedTitle',
          course
        FROM jsonb_array_elements($4::jsonb) AS course
        RETURNING 1
      )
      SELECT count(*)::text AS imported FROM inserted
    `,
    [term.year, term.term, term.campus, JSON.stringify(courses)],
  );

  return Number(result.rows[0].imported);
}

export interface CourseSearch extends SocTerm {
  query: string;
}

// "not_imported" means we hold nothing for this term, so it says nothing about what Rutgers offers.
export interface StoredCourseSearch {
  status: "ok" | "not_imported";
  data: RawSocCourse[];
  count: number;
}

async function termIsImported(term: SocTerm): Promise<boolean> {
  const result = await database().query<{ imported: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1 FROM soc_courses WHERE year = $1 AND term = $2 AND campus = $3
      ) AS imported
    `,
    [term.year, term.term, term.campus],
  );

  return result.rows[0].imported;
}

/** Which of these codes exist in the stored term. Full codes are "01:198:112", short are "198:112". */
export async function findStoredCourseCodes(
  term: SocTerm,
  fullCodes: string[],
  shortCodes: string[],
): Promise<{ imported: boolean; found: Set<string> }> {
  if (!(await termIsImported(term))) {
    return { imported: false, found: new Set() };
  }

  const result = await database().query<{ course_code: string }>(
    `
      SELECT course_code
      FROM soc_courses
      WHERE year = $1
        AND term = $2
        AND campus = $3
        AND (
          course_code = ANY($4::text[])
          OR split_part(course_code, ':', 2) || ':' || split_part(course_code, ':', 3) = ANY($5::text[])
        )
    `,
    [term.year, term.term, term.campus, fullCodes, shortCodes],
  );

  const found = new Set<string>();
  for (const row of result.rows) {
    found.add(row.course_code);
    found.add(row.course_code.split(":").slice(1).join(":"));
  }
  return { imported: true, found };
}

export async function searchStoredCourses(options: CourseSearch): Promise<StoredCourseSearch> {
  const query = `%${options.query}%`;
  const result = await database().query<{ payload: RawSocCourse }>(
    `
      SELECT payload
      FROM soc_courses
      WHERE year = $1
        AND term = $2
        AND campus = $3
        AND (
          $4 = ''
          OR course_code ILIKE $5
          OR subject ILIKE $5
          OR title ILIKE $5
          OR expanded_title ILIKE $5
        )
      ORDER BY course_code, title
      LIMIT 50
    `,
    [options.year, options.term, options.campus, options.query, query],
  );

  if (result.rows.length === 0 && !(await termIsImported(options))) {
    return { status: "not_imported", data: [], count: 0 };
  }

  return {
    status: "ok",
    data: result.rows.map((row) => row.payload),
    count: result.rows.length,
  };
}
