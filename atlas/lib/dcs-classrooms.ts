/**
 * Rooms that webapps.rutgers.edu/dcs/classrooms has a page for.
 *
 * The URL is `/dcs/classrooms/<BUILDING>-<ROOM>` and the server 404s anything
 * it does not know -- a building alone, or a real room DCS does not cover. So
 * the link can only be offered against a known list, or most of them break.
 *
 * MEASURED, not assumed. Against Fall 2026 this list covers:
 *   New Brunswick  68.4% of meetings (7,333 / 10,719), 284 of 713 rooms
 *   Newark          0.0% (0 / 2,608)
 *   Camden          0.0% (0 / 1,324)
 * Digital Classroom Services is a New Brunswick service; the other two
 * campuses are not in it at all, so no link is offered there.
 *
 * Hand-curated like `server/src/calendars/term-dates.ts`, and stale the moment
 * DCS adds a room. To refresh: fetch https://webapps.rutgers.edu/dcs/classrooms
 * and take every `data-id="<BUILDING>-<ROOM>"` on the page. A room that leaves
 * the list degrades to plain text, never to a broken link.
 */
export const DCS_CLASSROOMS: ReadonlySet<string> = new Set([
  "ABE-1180", "ABE-2200", "ABE-2225", "ABE-2250", "ABE-2400", "ABE-3200", "ABE-3450", "ABE-4225",
  "ABE-4400", "ABE-4450", "ABW-1100", "ABW-1125", "ABW-1150A", "ABW-1150B", "ABW-1170", "ABW-1245B",
  "ABW-2100", "ABW-2125", "ABW-2150", "ABW-2160", "ABW-3100", "ARC-103", "ARC-105", "ARC-107",
  "ARC-108", "ARC-110", "ARC-203", "ARC-204", "ARC-205", "ARC-206", "ARC-207", "ARC-212",
  "ARC-328", "ARC-333", "ARH-100", "ARH-200", "BE-003", "BE-011", "BE-013", "BE-100",
  "BE-101", "BE-111", "BE-119", "BE-121", "BE-201", "BE-213", "BE-219", "BE-221",
  "BE-250", "BE-251", "BE-252", "BE-253", "BH-211", "BIO-205", "BL-101", "BME-102",
  "BST-114A", "BST-116", "BT-123", "CA-A1", "CA-A2", "CA-A3", "CA-A4", "CA-A5",
  "CCB-1203", "CCB-1209", "CCB-1303", "CDL-102", "CDL-103", "CDL-109", "CDL-110", "CI-101",
  "CI-103", "CI-201", "CI-203", "CI-212", "COR-101", "DAV-122", "ED-025A", "ED-025B",
  "EN-B120", "FBO-108", "FH-A1", "FH-A2", "FH-A3", "FH-A4", "FH-A5", "FH-A6",
  "FH-B1", "FH-B2", "FH-B3", "FH-B4", "FH-B5", "FH-B6", "FNH-101", "FNH-205",
  "FOR-138A", "FOR-138B", "FOR-191B", "FSW-101", "FSW-105", "FSW-109", "HC-E128", "HC-N106",
  "HC-S120", "HC-S124", "HC-S126", "HCK-101", "HCK-112", "HCK-113", "HCK-114", "HCK-115",
  "HCK-117", "HCK-118", "HCK-119", "HCK-122", "HCK-123", "HCK-126", "HCK-127", "HCK-129",
  "HCK-130", "HCK-131", "HCK-132", "HCK-138", "HCK-201", "HCK-202", "HCK-204", "HCK-205",
  "HCK-206", "HCK-207", "HCK-209", "HCK-210", "HCK-211", "HCK-213", "HCK-214", "HCK-216",
  "HCK-218", "HH-A1", "HH-A2", "HH-A3", "HH-A4", "HH-A5", "HH-A6", "HH-A7",
  "HH-B2", "HH-B3", "HH-B4", "HH-B5", "HH-B6", "HLL-009", "HLL-114", "HLL-116",
  "HSB-106", "HSB-201", "HSB-204", "HSB-206", "KLG-002", "KLG-008", "KLG-010", "KLG-011",
  "KLG-013", "KLG-017", "LOR-020", "LOR-022", "LOR-024", "LOR-115", "LOR-124", "LSH-A102",
  "LSH-A121", "LSH-A139", "LSH-A140", "LSH-A142", "LSH-A143", "LSH-A232", "LSH-B105", "LSH-B109",
  "LSH-B110", "LSH-B111", "LSH-B112", "LSH-B115", "LSH-B116", "LSH-B117", "LSH-B121", "LSH-B123",
  "LSH-B205", "LSH-B267", "LSH-B269", "MI-100", "MU-111", "MU-112", "MU-113", "MU-114",
  "MU-115", "MU-204", "MU-207", "MU-208", "MU-210", "MU-211", "MU-212", "MU-213",
  "MU-301", "PH-111", "PH-115", "PHY-001", "RAB-001", "RAB-104", "RAB-109B", "RAB-110A",
  "RAB-110B", "RAB-204", "RAB-206", "RAB-207", "RAB-208", "RAB-209A", "RAB-209B", "RWH-102",
  "RWH-105", "RWH-206", "RWH-208", "SC-101", "SC-102", "SC-103", "SC-104", "SC-105",
  "SC-106", "SC-114", "SC-115", "SC-116", "SC-119", "SC-120", "SC-121", "SC-123",
  "SC-135", "SC-201", "SC-202", "SC-203", "SC-204", "SC-205", "SC-206", "SC-207",
  "SC-214", "SC-215", "SC-216", "SC-219", "SC-220", "SC-221", "SEC-104", "SEC-106",
  "SEC-111", "SEC-117", "SEC-118", "SEC-202", "SEC-203", "SEC-204", "SEC-205", "SEC-206",
  "SEC-207", "SEC-208", "SEC-209", "SEC-210", "SEC-211", "SEC-212", "SEC-216", "SEC-217",
  "SEC-218", "SEC-220", "TH-101", "TH-201", "TH-206", "TIL-103A", "TIL-103B", "TIL-103C",
  "TIL-103D", "TIL-105", "TIL-111L", "TIL-111M", "TIL-111N", "TIL-111P", "TIL-116", "TIL-123",
  "TIL-125", "TIL-127", "TIL-204", "TIL-207", "TIL-209", "TIL-224", "TIL-226", "TIL-230",
  "TIL-232", "TIL-242", "TIL-246", "TIL-251", "TIL-252", "TIL-253", "TIL-254", "TIL-257",
  "TIL-258", "TIL-264", "VD-211", "VH-104", "VH-105", "WAL-203", "WAL-210", "WL-128",
  "ZAM-EDR", "ZAM-MPR",
])

/** 306 rooms, captured 2026-08-05. */
export const DCS_CLASSROOM_COUNT = 306
