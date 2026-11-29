// Truth layer: deterministic checks of an answer against Rutgers data. No LLM decides a result.
// Pure (no server imports) so it can be tested with a fake lookup.

import type { ChatMessage } from "@/lib/chat/repository";
import { termLabel, type SocTerm } from "@/lib/soc/term";
import { extractCourseCodes } from "@/lib/tools/courseCheck";
import type { ChatStep } from "@/lib/tools/types";

/** The facts the checker needs about one course in one term. */
export interface CourseFacts {
  code: string; // "01:198:112"
  credits: number | null;
  prerequisites: string; // raw Schedule of Classes prerequisite text
  indexes: string[];
}

export type FactsResult =
  | { status: "ok"; courses: CourseFacts[] }
  | { status: "not_imported" }
  | { status: "error" };

/** Every course in `term` whose subject:number is `shortCode` (several schools can share one). */
export type FactsLookup = (term: SocTerm, shortCode: string) => Promise<FactsResult>;

export interface FactCheckInput {
  answer: string;
  /** Prior turns plus the latest question: where the student says what they've taken. */
  userMessages: string[];
  /** Codes that Schedule of Classes or Degree Navigator tools returned this question. */
  seenCodes: Set<string>;
  /** Term for lines that don't name one. */
  fallbackTerm: SocTerm;
  lookup: FactsLookup;
}

export interface FactCheckResult {
  status: "pass" | "fail" | "skipped";
  problems: string[];
  step: ChatStep;
}

const TERM_RE = /\b(Winter|Spring|Summer|Fall)\s+(20\d{2})\b/gi;
const TERM_CODES: Record<string, SocTerm["term"]> = { winter: "0", spring: "1", summer: "7", fall: "9" };
const NOT_OFFERED =
  /\b(?:not|isn't|isn’t|aren't|aren’t|no longer|never)\s+(?:being\s+)?(?:offered|available|listed|scheduled|running)\b|\bno sections?\b/i;
const CREDITS_RE = /\b(\d(?:\.\d)?)\s*-?\s*(?:credits?|cr)\b/gi;
const INDEX_RE = /\bindex(?:es)?(?:\s+(?:number|no\.?|#))?\s*[:#]?\s*(\d{5})\b/gi;
// The answer already warns about prerequisites on this line, so it isn't claiming eligibility.
const PREREQ_ACK =
  /prereq|pre-req|waiver|permission|\bSPN\b|\brequires?\b|\bneeds?\b|can't take|cannot take|not eligible|first take/i;
const TAKEN = /\b(?:taken|took|completed|finished|passed|done with|have had)\b/i;
const NOT_TAKEN = /\b(?:haven't|haven’t|have not|didn't|didn’t|did not|not yet|never)\b/i;
// Prerequisite text we can't evaluate from course codes alone.
const PREREQ_UNKNOWN = /placement|equivalent|greater|any course|instructor|department|approval|exam|test|standing/i;

const LABEL = "Fact check";

function short(code: string): string {
  return code.length === 10 ? code.slice(3) : code; // "01:198:112" -> "198:112"
}

function termsIn(text: string, campus: SocTerm["campus"]): SocTerm[] {
  const out = new Map<string, SocTerm>();
  for (const m of text.matchAll(TERM_RE)) {
    const term = TERM_CODES[m[1].toLowerCase()];
    out.set(`${m[2]}-${term}`, { year: Number(m[2]), term, campus });
  }
  return [...out.values()];
}

/** Codes the student says they've completed ("I've taken 01:198:111 and 198:112"). */
export function completedCourses(messages: string[]): Set<string> {
  const done = new Set<string>();
  for (const message of messages) {
    for (const sentence of message.split(/[.!?\n;]/)) {
      if (!TAKEN.test(sentence) || NOT_TAKEN.test(sentence)) continue;
      const { full, short: shortCodes } = extractCourseCodes(sentence);
      for (const code of [...full, ...shortCodes]) done.add(short(code));
    }
  }
  return done;
}

/**
 * Evaluates Schedule of Classes prerequisite text like
 * "((01:198:111 INTRO ) or (01:198:107 )) and (01:640:152 CALC II)".
 * Returns null when it can't decide (no codes, or a non-course condition like placement).
 */
export function prerequisitesMet(notes: string, done: Set<string>): boolean | null {
  const text = notes.replace(/<[^>]+>/g, " ");
  if (PREREQ_UNKNOWN.test(text)) return null;
  const tokens = text.match(/\(|\)|\band\b|\bor\b|\d{2}:\d{3}:\d{3}/gi) ?? [];
  if (!tokens.some((t) => /\d/.test(t))) return null;

  let i = 0;
  // or-expression := and-expression ("or" and-expression)*
  const parseOr = (): boolean | null => {
    let value = parseAnd();
    while (tokens[i]?.toLowerCase() === "or") {
      i++;
      const right = parseAnd();
      value = value === true || right === true ? true : value === null || right === null ? null : false;
    }
    return value;
  };
  // and-expression := atom ("and"? atom)*  (adjacent atoms count as "and")
  const parseAnd = (): boolean | null => {
    let value = parseAtom();
    while (i < tokens.length && tokens[i] !== ")" && tokens[i].toLowerCase() !== "or") {
      if (tokens[i].toLowerCase() === "and") i++;
      const right = parseAtom();
      value = value === false || right === false ? false : value === null || right === null ? null : true;
    }
    return value;
  };
  const parseAtom = (): boolean | null => {
    const token = tokens[i++];
    if (token === "(") {
      const value = parseOr();
      if (tokens[i] === ")") i++;
      return value;
    }
    if (token && /\d/.test(token)) return done.has(short(token));
    return null; // dangling operator or ")": malformed, can't decide
  };

  try {
    return parseOr();
  } catch {
    return null;
  }
}

/** Checks every claim in the answer that Schedule of Classes or Degree Navigator data can settle. */
export async function factCheck(input: FactCheckInput): Promise<FactCheckResult> {
  const { answer, seenCodes, fallbackTerm, lookup } = input;
  const campus = fallbackTerm.campus;
  const answerTerms = termsIn(answer, campus);
  const defaultTerm = answerTerms.length === 1 ? answerTerms[0] : fallbackTerm;
  const done = completedCourses(input.userMessages);

  const problems: string[] = [];
  const unverifiable = new Set<string>();
  let checked = 0;
  let failedLookup = false;

  const cache = new Map<string, Promise<FactsResult>>();
  const facts = (term: SocTerm, code: string) => {
    const key = `${term.year}-${term.term}-${term.campus}-${short(code)}`;
    if (!cache.has(key)) cache.set(key, lookup(term, short(code)));
    return cache.get(key)!;
  };
  // The record for this exact code: a full code must match its school, a short one any school.
  const find = (result: FactsResult, code: string) =>
    result.status === "ok"
      ? result.courses.find((c) => (code.length === 10 ? c.code === code : short(c.code) === code)) ?? null
      : null;
  const wasSeen = (code: string) => seenCodes.has(code) || seenCodes.has(short(code));

  const lines = answer.split("\n").map((line) => {
    const { full, short: shortCodes } = extractCourseCodes(line);
    const codes = [...full, ...shortCodes.filter((s) => !full.some((f) => short(f) === s))];
    const lineTerms = termsIn(line, campus);
    return { line, codes, lineTerms, terms: lineTerms.length ? lineTerms : [defaultTerm] };
  });

  // Codes named as the prerequisite of any course in the answer are citations of Rutgers data,
  // not offerings. Answers often explain a chain across lines ("416 needs 214", "214 needs 112").
  const cited = new Set<string>();
  for (const { codes, terms } of lines) {
    for (const code of codes) {
      for (const term of terms) {
        const course = find(await facts(term, code), code);
        for (const m of course?.prerequisites.match(/\d{2}:\d{3}:\d{3}/g) ?? []) cited.add(short(m));
      }
    }
  }

  // A course whose prerequisites are mentioned on any line naming it isn't a blind recommendation:
  // the answer can say "No, 416 needs 214" once and describe 416's sections on another line.
  const acknowledged = new Set<string>();
  for (const { line, codes } of lines) {
    if (PREREQ_ACK.test(line)) for (const code of codes) acknowledged.add(short(code));
  }

  for (const { line, codes, lineTerms, terms } of lines) {
    if (codes.length === 0) continue;
    const termNamed = lineTerms.length > 0 || answerTerms.length === 1;
    const negated = NOT_OFFERED.test(line);

    for (const code of codes) {
      // A course the student says they took is their history, not a claim about this term.
      if (cited.has(short(code)) || done.has(short(code))) {
        checked++;
        continue;
      }
      checked++;
      for (const term of terms) {
        const result = await facts(term, code);
        if (result.status === "error") {
          failedLookup = true;
          continue;
        }
        if (result.status === "not_imported") {
          if (termNamed) unverifiable.add(termLabel(term));
          continue;
        }
        const course = find(result, code);
        const name = termLabel(term);

        // 1. Offered: a term named with a course is a claim the course runs then.
        if (termNamed && negated && course) {
          problems.push(`The answer says ${code} isn't offered in ${name}, but it is in that term's Schedule of Classes.`);
        } else if (termNamed && !negated && !course) {
          problems.push(`${code} is not in the ${name} Schedule of Classes, but the answer presents it for that term.`);
        }

        // 2. Grounded: every code must come from Rutgers data (a tool result or this term).
        if (!termNamed && !course && !wasSeen(code)) {
          problems.push(`${code} did not come from any Rutgers data in this conversation and isn't in ${name}.`);
        }
        if (!course) continue;

        // 3-4. Credits and index, only when the line is about this one course.
        if (codes.length === 1) {
          for (const m of line.matchAll(CREDITS_RE)) {
            if (course.credits !== null && Number(m[1]) !== course.credits) {
              problems.push(`The answer gives ${code} ${m[1]} credits; Rutgers lists ${course.credits}.`);
            }
          }
          for (const m of line.matchAll(INDEX_RE)) {
            if (!course.indexes.includes(m[1])) {
              problems.push(`Index ${m[1]} is not a section of ${code} in ${name}.`);
            }
          }
        }

        // 5. Prerequisites: recommending a course the student can't take yet.
        if (done.size > 0 && !negated && !done.has(short(code)) && !acknowledged.has(short(code))) {
          if (prerequisitesMet(course.prerequisites, done) === false) {
            problems.push(
              `${code} has prerequisites the student hasn't said they completed ` +
                `(${course.prerequisites.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160)}). ` +
                `Say so, or don't recommend it.`,
            );
          }
        }
      }
    }
  }

  const unique = [...new Set(problems)];
  if (unique.length > 0) {
    return {
      status: "fail",
      problems: unique,
      step: { tool: "fact_check", label: LABEL, status: "warning", detail: unique.join(" ") },
    };
  }
  if (checked === 0) {
    return {
      status: "skipped",
      problems: [],
      step: { tool: "fact_check", label: LABEL, status: "empty", detail: "No course claims to check." },
    };
  }
  const notes = [
    unverifiable.size ? `Not imported, so not checked: ${[...unverifiable].join(", ")}.` : "",
    failedLookup ? "Course database was unavailable for some checks." : "",
  ].filter(Boolean);
  return {
    status: "pass",
    problems: [],
    step: {
      tool: "fact_check",
      label: LABEL,
      status: notes.length ? "empty" : "ok",
      detail: [`${checked} course ${checked === 1 ? "claim" : "claims"} match Rutgers data.`, ...notes].join(" "),
    },
  };
}

/** What the model reads after a failed check, so its next try can fix exactly these. */
export function retryInstruction(problems: string[]): string {
  return [
    "Your previous answer failed an automatic check against Rutgers data:",
    ...problems.map((p) => `- ${p}`),
    "Write the answer again so every course, term, credit, index and prerequisite matches the tool data.",
    "Call search_courses again if you need to. Do not mention this check.",
  ].join("\n");
}

export function userMessagesOf(history: ChatMessage[], latest: string): string[] {
  return [...history.filter((m) => m.role === "user").map((m) => m.content), latest];
}
