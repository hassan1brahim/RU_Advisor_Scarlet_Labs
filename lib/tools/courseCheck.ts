import type { SocTerm } from "@/lib/soc/term";
import type { ChatStep } from "@/lib/tools/types";

// "01:198:112" (school:subject:number) and "198:112" (subject:number).
const FULL_CODE = /(?<![\d:])\d{2}:\d{3}:\d{3}(?![\d:])/g;
const SHORT_CODE = /(?<![\d:])\d{3}:\d{3}(?![\d:])/g;

export function extractCourseCodes(answer: string): { full: string[]; short: string[] } {
  const full = [...new Set(answer.match(FULL_CODE) ?? [])];
  const short = [...new Set(answer.match(SHORT_CODE) ?? [])];
  return { full, short };
}

export type CodeLookup = (
  term: SocTerm,
  full: string[],
  short: string[],
) => Promise<{ imported: boolean; found: Set<string> }>;

export interface CourseCheckResult {
  note: string;
  step: ChatStep | null;
}

const LABEL = "Course-code check";

/**
 * Looks up every course code the answer mentions in the stored Schedule of Classes.
 * Codes that aren't there get a note under the answer; the model never decides this.
 */
export async function checkCourseCodes(
  answer: string,
  term: SocTerm,
  termName: string,
  lookup: CodeLookup,
  seen: Set<string> = new Set(),
): Promise<CourseCheckResult> {
  const codes = extractCourseCodes(answer);
  const total = codes.full.length + codes.short.length;
  if (total === 0) return { note: "", step: null };

  // Codes a tool returned this turn came from Rutgers data; only the rest need a lookup.
  // A full code also counts when the tool gave its short form ("198:111" for "01:198:111").
  const full = codes.full.filter((code) => !seen.has(code) && !seen.has(code.slice(3)));
  const short = codes.short.filter((code) => !seen.has(code));
  if (full.length + short.length === 0) {
    return {
      note: "",
      step: { tool: "course_check", label: LABEL, status: "ok", detail: `All ${total} codes came from Rutgers data.` },
    };
  }

  if (!process.env.DATABASE_URL) {
    return {
      note: "",
      step: { tool: "course_check", label: LABEL, status: "empty", detail: "Skipped: no course database configured." },
    };
  }

  let result: Awaited<ReturnType<CodeLookup>>;
  try {
    result = await lookup(term, full, short);
  } catch (error: unknown) {
    console.error("Course-code check failed", error);
    return {
      note: "",
      step: { tool: "course_check", label: LABEL, status: "error", detail: "Course database unavailable." },
    };
  }

  if (!result.imported) {
    return {
      note: "",
      step: { tool: "course_check", label: LABEL, status: "empty", detail: `Skipped: ${termName} isn't imported.` },
    };
  }

  const missing = [...full, ...short].filter((code) => !result.found.has(code));
  if (missing.length === 0) {
    return {
      note: "",
      step: {
        tool: "course_check",
        label: LABEL,
        status: "ok",
        detail: `All ${total} codes match Rutgers data or ${termName}.`,
      },
    };
  }

  return {
    note:
      `\n\n> **Course check:** not found in the ${termName} Schedule of Classes: ` +
      `${missing.join(", ")}. It may not be offered that term, or the code may be wrong.`,
    step: {
      tool: "course_check",
      label: LABEL,
      status: "warning",
      detail: `${missing.length} of ${total} codes not found in ${termName}: ${missing.join(", ")}`,
    },
  };
}
