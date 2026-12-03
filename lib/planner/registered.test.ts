import { describe, expect, it } from "vitest";

import { registeredFutureCourses } from "./registered";

const DEC_3_2026 = new Date("2026-12-03T15:00:00Z");

describe("registeredFutureCourses", () => {
  it("keeps in-progress courses from a term that hasn't started", () => {
    const out = registeredFutureCourses(
      [
        { subject: "198", number: "344", grade: "In Progress", semester: "Spring 2027" },
        { subject: "198", number: "206", grade: "In Progress", semester: "Fall 2026" },
        { subject: "198", number: "214", grade: "A", semester: "Spring 2026" },
      ],
      DEC_3_2026,
    );
    expect(out).toEqual([{ subject: "198", number: "344", year: "2027", term: "spring" }]);
  });

  it("drops duplicates and rows without a term", () => {
    const out = registeredFutureCourses(
      [
        { subject: "198", number: "417", grade: "In Progress", semester: "Spring 2027" },
        { subject: "198", number: "417", grade: "In Progress", semester: "Spring 2027" },
        { subject: "960", number: "212", grade: "In Progress", semester: null },
      ],
      DEC_3_2026,
    );
    expect(out).toHaveLength(1);
  });
});
