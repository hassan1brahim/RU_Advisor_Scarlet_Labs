import { describe, expect, it } from "vitest";

import { meetingLines, sectionDetails } from "./sections";

const meeting = (extra: Record<string, string>) => ({
  campusName: "BUSCH",
  meetingModeDesc: "LEC",
  buildingCode: "SEC",
  roomNumber: "111",
  ...extra,
});

describe("sectionDetails", () => {
  it("reads 01:198:211 section 01 the way a student would", () => {
    // Spring 2027, index 14447: lecture Tue + Fri, recitation Thu, all on Busch.
    const details = sectionDetails({
      instructors: [{ name: "FIRNER" }],
      meetingTimes: [
        meeting({ meetingDay: "T", startTimeMilitary: "1210", endTimeMilitary: "1330" }),
        meeting({ meetingDay: "F", startTimeMilitary: "1210", endTimeMilitary: "1330" }),
        meeting({
          meetingDay: "H",
          startTimeMilitary: "1225",
          endTimeMilitary: "1320",
          meetingModeDesc: "RECIT",
          buildingCode: "BME",
          roomNumber: "102",
        }),
      ],
    });
    expect(details).toEqual({
      instructors: ["FIRNER"],
      campus: "Busch",
      meetings: ["Tue Fri 12:10-1:30 PM, lecture, SEC 111", "Thu 12:25-1:20 PM, recitation, BME 102"],
    });
  });

  it("flips LAST, FIRST names and names every campus a section meets on", () => {
    const details = sectionDetails({
      instructors: [{ name: "GOEL, APOORVA" }, { name: "" }],
      meetingTimes: [
        meeting({ meetingDay: "M", startTimeMilitary: "0830", endTimeMilitary: "0950" }),
        meeting({ meetingDay: "W", startTimeMilitary: "1800", endTimeMilitary: "1920", campusName: "COLLEGE AVENUE" }),
      ],
    });
    expect(details.instructors).toEqual(["APOORVA GOEL"]);
    expect(details.campus).toBe("Busch + College Ave");
  });

  it("has no campus or meetings when Rutgers lists none", () => {
    expect(sectionDetails({})).toEqual({ instructors: [], campus: null, meetings: [] });
  });
});

describe("meetingLines", () => {
  it("shows AM and PM on both ends only when a class crosses noon", () => {
    expect(meetingLines([meeting({ meetingDay: "M", startTimeMilitary: "1120", endTimeMilitary: "1240" })])).toEqual([
      "Mon 11:20 AM-12:40 PM, lecture, SEC 111",
    ]);
  });

  it("describes online and by-arrangement sections without a time", () => {
    expect(
      meetingLines([{ campusName: "ONLINE", meetingModeDesc: "ONLINE INSTRUCTION(INTERNET)", meetingDay: "" }]),
    ).toEqual(["online, no set meeting time"]);
    expect(meetingLines([{ meetingModeDesc: "PROJ-IND", meetingDay: "" }])).toEqual(["independent study, time by arrangement"]);
  });
});
