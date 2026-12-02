import { describe, expect, it } from "vitest";

import { allowedPath } from "./allowlist";

describe("allowedPath", () => {
  it("passes planner routes", () => {
    expect(allowedPath(["degree-plan"])).toBe("degree-plan");
    expect(allowedPath(["completed-courses", "198", "111"])).toBe("completed-courses/198/111");
    expect(allowedPath(["graduation", "my-degrees", "9062"])).toBe("graduation/my-degrees/9062");
  });

  it("blocks routes off the list", () => {
    expect(allowedPath(["admin", "users"])).toBeNull();
    expect(allowedPath(["advisor", "chat", "stream"])).toBeNull();
  });

  it("blocks path tricks that would escape an allowed prefix", () => {
    expect(allowedPath(["courses", "..", "admin", "users"])).toBeNull();
    expect(allowedPath(["courses", "../admin", "users"])).toBeNull();
    expect(allowedPath(["courses", "..\\admin"])).toBeNull();
    expect(allowedPath(["courses", "%2e%2e"])).toBeNull();
    expect(allowedPath(["courses", "."])).toBeNull();
  });
});
