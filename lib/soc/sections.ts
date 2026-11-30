/** Turn one raw Schedule of Classes section into the short facts a student reads: who, where, when. */

type Raw = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function list(value: unknown): Raw[] {
  return Array.isArray(value) ? (value as Raw[]) : [];
}

/** SOC writes "LAST, FIRST"; flip it so a list of names reads unambiguously. */
export function instructorName(raw: unknown): string {
  const [last, first] = text((raw as Raw)?.name).split(",").map((part) => part.trim());
  return first ? `${first} ${last}` : (last ?? "");
}

const CAMPUS_NAMES: Record<string, string> = {
  "COLLEGE AVENUE": "College Ave",
  BUSCH: "Busch",
  LIVINGSTON: "Livingston",
  "DOUGLAS/COOK": "Cook/Douglas",
  "DOWNTOWN NB": "Downtown New Brunswick",
  ONLINE: "Online",
};

function campusName(raw: string): string {
  if (!raw) return "";
  return CAMPUS_NAMES[raw] ?? raw.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

const DAY_NAMES: Record<string, string> = {
  M: "Mon",
  T: "Tue",
  W: "Wed",
  H: "Thu",
  F: "Fri",
  S: "Sat",
  U: "Sun",
};

const MODE_NAMES: Record<string, string> = {
  LEC: "lecture",
  RECIT: "recitation",
  LAB: "lab",
  SEM: "seminar",
  STUDIO: "studio",
  "ONLINE INSTRUCTION(INTERNET)": "online",
  "PROJ-IND": "independent study",
  "PROJ-GRP": "group project",
  "RSCH-MA": "research",
  "MUS-INDV": "music lesson",
  "MUS-GRP": "music ensemble",
  INTERNSP: "internship",
  "FLD WRK": "field work",
  "LANG-WKP": "language workshop",
  "PHY ED-M": "physical education",
};

/** "1330" -> { clock: "1:30", half: "PM" } */
function clock(military: string): { clock: string; half: string } | null {
  if (!/^\d{4}$/.test(military)) return null;
  const hours = Number(military.slice(0, 2));
  const minutes = military.slice(2);
  return { clock: `${hours % 12 || 12}:${minutes}`, half: hours < 12 ? "AM" : "PM" };
}

/** "1210"-"1330" -> "12:10-1:30 PM"; "1120"-"1240" -> "11:20 AM-12:40 PM" */
function timeRange(start: string, end: string): string {
  const a = clock(start);
  const b = clock(end);
  if (!a || !b) return "";
  return a.half === b.half
    ? `${a.clock}-${b.clock} ${b.half}`
    : `${a.clock} ${a.half}-${b.clock} ${b.half}`;
}

/**
 * One line per distinct meeting, with days merged:
 * "Tue Fri 12:10-1:30 PM, lecture, SEC 111".
 */
export function meetingLines(rawMeetings: unknown): string[] {
  const merged = new Map<string, string[]>();

  for (const meeting of list(rawMeetings)) {
    const time = timeRange(text(meeting.startTimeMilitary), text(meeting.endTimeMilitary));
    const modeRaw = text(meeting.meetingModeDesc);
    const mode = MODE_NAMES[modeRaw] ?? modeRaw.toLowerCase();
    const room = [text(meeting.buildingCode), text(meeting.roomNumber)].filter(Boolean).join(" ");

    let rest: string;
    if (time) rest = [time, mode, room].filter(Boolean).join(", ");
    else if (mode === "online") rest = "online, no set meeting time";
    else rest = [mode, "time by arrangement"].filter(Boolean).join(", ");

    const day = DAY_NAMES[text(meeting.meetingDay)];
    const days = merged.get(rest) ?? [];
    if (day && !days.includes(day)) days.push(day);
    merged.set(rest, days);
  }

  return [...merged].map(([rest, days]) => (days.length ? `${days.join(" ")} ${rest}` : rest));
}

/** Who teaches a section, which campus it meets on, and when. */
export function sectionDetails(section: Raw) {
  const campuses = new Set(
    list(section.meetingTimes).map((m) => campusName(text(m.campusName))).filter(Boolean),
  );
  return {
    instructors: list(section.instructors).map(instructorName).filter(Boolean),
    campus: [...campuses].join(" + ") || null,
    meetings: meetingLines(section.meetingTimes),
  };
}
