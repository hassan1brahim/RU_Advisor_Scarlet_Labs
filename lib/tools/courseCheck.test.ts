import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { checkCourseCodes, extractCourseCodes, type CodeLookup } from "./courseCheck";

const term = { year: 2027, term: "1", campus: "NB" } as const;
const name = "Spring 2027 (New Brunswick)";

describe("extractCourseCodes", () => {
  it("finds full and short codes without double-counting", () => {
    const codes = extractCourseCodes("Take 01:198:112 and 198:205, then 01:198:112 again.");
    expect(codes).toEqual({ full: ["01:198:112"], short: ["198:205"] });
  });

  it("ignores times and longer numbers", () => {
    expect(extractCourseCodes("Meets 10:20 to 11:40, room 1234:5678")).toEqual({ full: [], short: [] });
  });
});

describe("checkCourseCodes", () => {
  beforeEach(() => vi.stubEnv("DATABASE_URL", "postgres://test"));
  afterEach(() => vi.unstubAllEnvs());

  const lookup = (found: string[], imported = true): CodeLookup =>
    vi.fn(async () => ({ imported, found: new Set(found) }));

  it("adds nothing when the answer has no codes", async () => {
    const result = await checkCourseCodes("No codes here.", term, name, lookup([]));
    expect(result).toEqual({ note: "", step: null });
  });

  it("passes when every code exists", async () => {
    const result = await checkCourseCodes("01:198:112", term, name, lookup(["01:198:112"]));
    expect(result.note).toBe("");
    expect(result.step?.status).toBe("ok");
  });

  it("flags codes missing from the term", async () => {
    const result = await checkCourseCodes(
      "Take 01:198:112 and 01:198:999.",
      term,
      name,
      lookup(["01:198:112"]),
    );
    expect(result.step?.status).toBe("warning");
    expect(result.note).toContain("01:198:999");
    expect(result.note).not.toContain("01:198:112");
  });

  it("trusts codes a tool already returned and only looks up the rest", async () => {
    const spy = lookup([]);
    const result = await checkCourseCodes(
      "Needs 01:198:111 first; also 01:198:999.",
      term,
      name,
      spy,
      new Set(["01:198:111"]),
    );
    expect(spy).toHaveBeenCalledWith(term, ["01:198:999"], []);
    expect(result.note).toContain("01:198:999");
    expect(result.note).not.toContain("01:198:111");
  });

  it("trusts a full code whose short form a tool returned", async () => {
    const spy = lookup([]);
    const result = await checkCourseCodes("01:198:111", term, name, spy, new Set(["198:111"]));
    expect(spy).not.toHaveBeenCalled();
    expect(result.step?.status).toBe("ok");
  });

  it("skips the lookup when every code came from a tool", async () => {
    const spy = lookup([]);
    const result = await checkCourseCodes("01:198:111", term, name, spy, new Set(["01:198:111"]));
    expect(spy).not.toHaveBeenCalled();
    expect(result.step?.status).toBe("ok");
  });

  it("skips, without a note, when the term isn't imported", async () => {
    const result = await checkCourseCodes("01:198:999", term, name, lookup([], false));
    expect(result.note).toBe("");
    expect(result.step?.status).toBe("empty");
  });

  it("reports a database failure as an error, never as missing codes", async () => {
    const failing: CodeLookup = vi.fn(async () => {
      throw new Error("connection refused");
    });
    const result = await checkCourseCodes("01:198:999", term, name, failing);
    expect(result.note).toBe("");
    expect(result.step?.status).toBe("error");
  });

  it("skips when no database is configured", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const spy = lookup([]);
    const result = await checkCourseCodes("01:198:999", term, name, spy);
    expect(spy).not.toHaveBeenCalled();
    expect(result.step?.status).toBe("empty");
  });
});
