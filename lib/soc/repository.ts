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

interface CourseSearch extends SocTerm {
  query: string;
}

export async function searchStoredCourses(options: CourseSearch) {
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

  return {
    data: result.rows.map((row) => row.payload),
    count: result.rows.length,
  };
}
