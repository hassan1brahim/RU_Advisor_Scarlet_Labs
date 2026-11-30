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
        { number: "01", index: "14501", openStatus: false, instructors: [{ name: "CENTENO" }] },
        { number: "H1", index: "14502", openStatus: true, instructors: [{ name: "CENTENO" }, { name: "GOEL, APOORVA" }] },
      ],
    });
    expect(course).toEqual({
      code: "01:198:112",
      title: "DATA STRUCTURES",
      credits: 4,
      prerequisites: "(01:198:111 INTRO COMPUTER SCI )",
      core: ["QQ"],
      section_count: 2,
      sections: [
        { number: "01", index: "14501", open: false, honors: false, instructors: ["CENTENO"], campus: null, meetings: [] },
        {
          number: "H1",
          index: "14502",
          open: true,
          honors: true,
          instructors: ["CENTENO", "APOORVA GOEL"],
          campus: null,
          meetings: [],
        },
      ],
      instructors: ["CENTENO", "APOORVA GOEL"],
    });
  });
});

describe("section details", () => {
  it("are left out when a search returns many courses", () => {
    const course = compactCourse(
      { courseString: "01:198:211", sections: [{ number: "01", index: "14447", instructors: [{ name: "FIRNER" }] }] },
      false,
    );
    expect(course.sections[0]).toEqual({ number: "01", index: "14447", open: false, honors: false });
    expect(course.instructors).toEqual(["FIRNER"]);
  });
});

describe("honors sections", () => {
  const section = (extra: Record<string, unknown>) =>
    compactCourse({ courseString: "16:750:702", sections: [{ number: "H3", index: "1", ...extra }] })
      .sections[0].honors;

  it("doesn't treat a grad research H section as honors", () => {
    expect(section({})).toBe(false);
  });

  it("trusts Rutgers' honors program tags and notes", () => {
    expect(section({ honorPrograms: [{ code: "8" }] })).toBe(true);
    expect(section({ sectionNotes: "OPEN TO HONORS COLLEGE ONLY" })).toBe(true);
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

describe("Rutgers web tools", () => {
  it("cites a page it read and doesn't treat its course codes as Rutgers data", async () => {
    const page = await import("@/lib/rutgersweb/page");
    vi.spyOn(page, "readRutgersPage").mockResolvedValue({
      status: "ok", url: "https://cs.rutgers.edu/syn", title: "Synopses", text: "01:198:344 covers algorithms.",
      truncated: false, links: [], message: "",
    });
    const run = new ToolRun();
    const output = (await run.call("read_rutgers_page", { url: "https://cs.rutgers.edu/syn" })) as { status: string };
    expect(output.status).toBe("ok");
    expect([...run.sources.keys()]).toEqual(["https://cs.rutgers.edu/syn"]);
    expect(run.sources.get("https://cs.rutgers.edu/syn")?.sourceType).toBe("rutgers_official");
    expect(run.seenCodes.has("01:198:344")).toBe(false);
  });
});
