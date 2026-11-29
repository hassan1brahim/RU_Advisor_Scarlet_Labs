import { describe, expect, it, vi } from "vitest";

import { completedCourses, factCheck, prerequisitesMet, type CourseFacts, type FactsLookup } from "./factCheck";

const spring27 = { year: 2027, term: "1", campus: "NB" } as const;

// Spring 2027 has 111, 112, 214 (needs 112) and 416 (needs 214); Fall 2027 isn't imported.
const catalog: Record<string, CourseFacts[]> = {
  "198:111": [{ code: "01:198:111", credits: 4, prerequisites: "", indexes: ["10001"] }],
  "198:112": [
    { code: "01:198:112", credits: 4, prerequisites: "((01:198:111 INTRO CS ) or (14:332:252 PROG ))", indexes: ["10002", "10003"] },
  ],
  "198:214": [{ code: "01:198:214", credits: 4, prerequisites: "(01:198:112 DATA STRUC )", indexes: ["10005"] }],
  "198:416": [{ code: "01:198:416", credits: 4, prerequisites: "(01:198:214 SYSTEMS PROG )", indexes: ["10004"] }],
};
const lookup: FactsLookup = vi.fn(async (term, code) =>
  term.term === "9" ? { status: "not_imported" as const } : { status: "ok" as const, courses: catalog[code] ?? [] },
);

function check(answer: string, options: { user?: string[]; seen?: string[] } = {}) {
  return factCheck({
    answer,
    userMessages: options.user ?? ["What should I take?"],
    seenCodes: new Set(options.seen ?? []),
    fallbackTerm: spring27,
    lookup,
  });
}

describe("prerequisitesMet", () => {
  it("evaluates and/or with parentheses", () => {
    const notes = "((01:198:111 INTRO ) or (01:198:107 )) and (01:640:152 CALC II)";
    expect(prerequisitesMet(notes, new Set(["198:111", "640:152"]))).toBe(true);
    expect(prerequisitesMet(notes, new Set(["198:107"]))).toBe(false);
  });

  it("can't decide placement or non-course conditions", () => {
    expect(prerequisitesMet("(01:640:115 ) or placement test", new Set())).toBeNull();
    expect(prerequisitesMet("", new Set())).toBeNull();
  });
});

describe("completedCourses", () => {
  it("reads what the student says they took, not what they haven't", () => {
    const done = completedCourses(["I've taken 01:198:111 and 640:152. I haven't taken 198:211 yet."]);
    expect([...done].sort()).toEqual(["198:111", "640:152"]);
  });
});

describe("factCheck", () => {
  it("passes claims that match the term", async () => {
    const result = await check("Take 01:198:112 in Spring 2027 (4 credits, index 10002).");
    expect(result.status).toBe("pass");
    expect(result.step.status).toBe("ok");
  });

  it("fails a course claimed for a term it isn't in (mixed-up code)", async () => {
    const result = await check("In Spring 2027, take 01:198:417 Distributed Systems.");
    expect(result.status).toBe("fail");
    expect(result.problems[0]).toContain("01:198:417");
  });

  it("fails a false 'not offered' claim, passes a true one", async () => {
    expect((await check("01:198:112 isn't offered in Spring 2027.")).status).toBe("fail");
    expect((await check("01:198:417 is not offered in Spring 2027.")).status).toBe("pass");
  });

  it("fails wrong credits and a wrong index", async () => {
    expect((await check("01:198:112 is 3 credits in Spring 2027.")).problems[0]).toContain("Rutgers lists 4");
    expect((await check("Spring 2027: 01:198:112, index 99999.")).problems[0]).toContain("99999");
  });

  it("accepts a code only a tool returned (Degree Navigator) when no term is named", async () => {
    expect((await check("01:198:999 counts toward the major.", { seen: ["01:198:999"] })).status).toBe("pass");
    expect((await check("01:198:999 counts toward the major.")).status).toBe("fail");
  });

  it("fails a recommendation whose prerequisites the student hasn't met", async () => {
    const user = ["I've taken 01:198:111 and 01:198:112."];
    const result = await check("You can take 01:198:416 in Spring 2027.", { user });
    expect(result.status).toBe("fail");
    expect(result.problems[0]).toContain("prerequisites");
  });

  it("passes the same course when the answer mentions the prerequisite", async () => {
    const user = ["I've taken 01:198:111 and 01:198:112."];
    const answer = "01:198:416 runs in Spring 2027, but it requires 01:198:214 first.";
    expect((await check(answer, { user })).status).toBe("pass");
  });

  it("doesn't treat a course the student took as offered this term", async () => {
    const user = ["I've taken 01:198:111 and 01:198:107."];
    const answer = "With 01:198:107 done, Spring 2027 has 01:198:112 for you.";
    expect((await check(answer, { user })).status).toBe("pass");
  });

  it("reads a prerequisite chain explained across lines as citations", async () => {
    const user = ["I've taken 01:198:111. Can I take 01:198:416 in Spring 2027?"];
    const answer = "Not yet: 01:198:416 requires 01:198:214.\nYour path: 01:198:112, then 01:198:214.";
    expect((await check(answer, { user })).status).toBe("pass");
  });

  it("accepts a 'no' that names the prerequisites on another line than the course details", async () => {
    // Shape of a real DeepSeek draft the per-line rule rejected three times.
    const user = ["I've taken 01:198:111. Can I take 01:198:416 in Spring 2027?"];
    const answer = [
      "No, not on 01:198:111 alone: it isn't a prerequisite for 01:198:416.",
      "What the Spring 2027 listing shows for 01:198:416 (4 credits):",
      "- Two sections, index 10004",
    ].join("\n");
    expect((await check(answer, { user })).status).toBe("pass");
  });

  it("doesn't check terms that aren't imported, and says so", async () => {
    const result = await check("Take 01:198:777 in Fall 2027.");
    expect(result.status).toBe("pass");
    expect(result.step.detail).toContain("Not imported");
  });

  it("skips answers with no course codes", async () => {
    expect((await check("Talk to your advisor.")).status).toBe("skipped");
  });
});
