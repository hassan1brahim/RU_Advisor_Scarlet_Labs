import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/tools/lookups", () => ({
  lookupCourses: vi.fn(async ({ query }: { query: string }) =>
    query === "data structures"
      ? { status: "ok", count: 1, data: [{ courseString: "01:198:112", preReqNotes: "(01:198:111 INTRO )" }] }
      : { status: "not_imported", data: [], count: 0 },
  ),
  lookupDegrees: vi.fn(async () => ({ status: "error", source: "atlasru", message: "ATLASRU_API_KEY is missing." })),
  lookupDegree: vi.fn(),
  lookupDegreesForCourse: vi.fn(),
}));

import { ToolRun, compactCourse } from "./registry";
import { defaultTerm, termLabel } from "@/lib/soc/term";

describe("compactCourse", () => {
  it("keeps only what an answer needs", () => {
    const course = compactCourse({
      courseString: "01:198:112",
      title: "DATA STRUCTURES",
      expandedTitle: "",
      credits: 4,
      preReqNotes: "(01:198:111 INTRO COMPUTER SCI )",
      coreCodes: [{ coreCode: "QQ" }, { coreCode: "QQ" }],
      sections: [
        { instructors: [{ name: "CENTENO" }] },
        { instructors: [{ name: "CENTENO" }, { name: "GOEL, APOORVA" }] },
      ],
    });
    expect(course).toEqual({
      code: "01:198:112",
      title: "DATA STRUCTURES",
      credits: 4,
      prerequisites: "(01:198:111 INTRO COMPUTER SCI )",
      core: ["QQ"],
      sections: 2,
      instructors: ["CENTENO", "APOORVA GOEL"],
    });
  });
});

describe("ToolRun", () => {
  it("reports a term that isn't imported as empty, not as zero courses", async () => {
    const run = new ToolRun();
    const output = await run.call("search_courses", { query: "calculus" });
    expect(output).toMatchObject({ status: "not_imported" });
    expect(run.steps[0]).toMatchObject({ tool: "search_courses", status: "empty" });
    expect(run.lastTerm).toEqual(defaultTerm());
  });

  it("remembers course codes that came back from Rutgers data", async () => {
    const run = new ToolRun();
    await run.call("search_courses", { query: "data structures" });
    expect([...run.seenCodes].sort()).toEqual(["01:198:111", "01:198:112"]);
  });

  it("passes AtlasRU errors through as errors", async () => {
    const run = new ToolRun();
    const output = await run.call("search_degrees", { query: "computer science" });
    expect(output).toMatchObject({ status: "error" });
    expect(run.steps[0].status).toBe("error");
  });

  it("records unknown tools instead of throwing", async () => {
    const run = new ToolRun();
    const output = await run.call("drop_course", {});
    expect(output).toMatchObject({ status: "error" });
    expect(run.steps[0].status).toBe("error");
  });
});

describe("defaultTerm", () => {
  it("plans for next Spring in November", () => {
    expect(termLabel(defaultTerm(new Date(2026, 10, 7)))).toBe("Spring 2027 (New Brunswick)");
  });
  it("plans for Fall in the summer", () => {
    expect(defaultTerm(new Date(2026, 5, 1))).toEqual({ year: 2026, term: "9", campus: "NB" });
  });
});
