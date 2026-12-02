import { describe, expect, it } from "vitest";

import { hasToolMarkup } from "./toolMarkup";

describe("hasToolMarkup", () => {
  it("catches DeepSeek's DSML tool calls written as text", () => {
    expect(hasToolMarkup('<｜｜DSML｜｜ calls>\n<｜｜DSML｜｜ invoke name="search_courses">')).toBe(true);
    expect(hasToolMarkup("<||DSML|| invoke name=\"get_degree\">")).toBe(true);
    expect(hasToolMarkup('<invoke name="search_courses">')).toBe(true);
  });

  it("leaves a normal answer alone", () => {
    expect(hasToolMarkup("Take **01:198:344** next. It needs 01:198:112 < 01:198:206 in order.")).toBe(false);
  });
});
