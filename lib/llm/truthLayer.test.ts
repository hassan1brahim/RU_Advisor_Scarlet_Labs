import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/tools/lookups", () => ({
  lookupCourses: vi.fn(),
  lookupDegrees: vi.fn(),
  lookupDegree: vi.fn(),
  lookupDegreesForCourse: vi.fn(),
}));

import { MAX_ATTEMPTS, UNVERIFIED_ANSWER, answerWithTruthLayer } from "./index";
import { ToolRun } from "@/lib/tools/registry";
import type { FactsLookup } from "@/lib/truth/factCheck";

const lookup: FactsLookup = async (_term, code) => ({
  status: "ok",
  courses: code === "198:112" ? [{ code: "01:198:112", credits: 4, prerequisites: "", indexes: [] }] : [],
});
const wrong = "Take 01:198:417 in Spring 2027.";
const right = "Take 01:198:112 in Spring 2027.";

describe("answerWithTruthLayer", () => {
  it("returns a passing answer after one call", async () => {
    const generate = vi.fn(async () => right);
    const reply = await answerWithTruthLayer([], "Plan my spring", generate, lookup);
    expect(reply.answer).toBe(right);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("sends the problems back and accepts a fixed retry", async () => {
    const generate = vi.fn().mockResolvedValueOnce(wrong).mockResolvedValueOnce(right);
    const reply = await answerWithTruthLayer([], "Plan my spring", generate, lookup);
    expect(reply.answer).toBe(right);
    const [turns, prompt] = generate.mock.calls[1];
    expect(turns).toEqual([
      { role: "user", content: "Plan my spring" },
      { role: "assistant", content: wrong },
    ]);
    expect(prompt).toContain("01:198:417");
    expect(reply.steps.map((s) => s.status)).toEqual(["warning", "ok"]);
  });

  it(`stops after ${MAX_ATTEMPTS} failed tries without showing the answer`, async () => {
    const generate = vi.fn(async () => wrong);
    const reply = await answerWithTruthLayer([], "Plan my spring", generate, lookup);
    expect(generate).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect(reply.answer).toBe(UNVERIFIED_ANSWER);
    expect(reply.answer).not.toContain("01:198:417");
  });

  it("lets web search answers bypass the check", async () => {
    const run = new ToolRun();
    const generate = vi.fn(async (_h: unknown, _p: unknown, r: ToolRun) => {
      r.sources.set("https://example.rutgers.edu", {
        title: "Page", url: "https://example.rutgers.edu", sourceType: "rutgers_official",
        domain: "example.rutgers.edu", published: null, excerpt: "", caveat: "Rutgers website",
      });
      return wrong;
    });
    const reply = await answerWithTruthLayer([], "Is the library open Sunday?", generate, lookup, run);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(reply.answer).toContain(wrong);
    expect(reply.steps.at(-1)?.detail).toContain("web search");
  });
});
