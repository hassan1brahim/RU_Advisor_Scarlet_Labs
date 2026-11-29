import { describe, expect, it } from "vitest";

import { extractCourseCodes } from "./courseCheck";

describe("extractCourseCodes", () => {
  it("finds full and short codes without double-counting", () => {
    const codes = extractCourseCodes("Take 01:198:112 and 198:205, then 01:198:112 again.");
    expect(codes).toEqual({ full: ["01:198:112"], short: ["198:205"] });
  });

  it("ignores times and longer numbers", () => {
    expect(extractCourseCodes("Meets 10:20 to 11:40, room 1234:5678")).toEqual({ full: [], short: [] });
  });
});
