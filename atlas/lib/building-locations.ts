/**
 * New Brunswick building codes resolved to a real point on the map.
 *
 * The second half of `where is my class`. Digital Classroom Services answers
 * it precisely but only for the rooms it publishes, which is 50.1% of all Fall
 * 2026 meetings that carry a room. This table answers the weaker question --
 * which BUILDING -- for a further 21.4%, taking the two together to 71.5%.
 *
 * It is NOT a fallback for a room DCS covers. A room page beats a building pin,
 * so this is only consulted when {@link classroomUrl} returns null.
 *
 * Derived, not hand-typed, by joining two public sources on the Rutgers
 * facility building number:
 *   1. `data/exports/ss_rooms.json` maps a building CODE to its
 *      `building_num` (695 rooms, exported 2026-06-20).
 *   2. The ArcGIS layer `Completed_Rutgers_Building_List` maps that number to
 *      a name and coordinates (1,116 buildings). It is the same ArcGIS
 *      organisation maps.rutgers.edu itself loads.
 * Every code resolved to exactly ONE building number, so no entry here is a
 * guess between two candidates.
 *
 * NEW BRUNSWICK ONLY, because source 1 is. Building codes are unique only
 * WITHIN a campus, so a Newark meeting must never be looked up in this table:
 * it would resolve a Newark code to a New Brunswick building and send the
 * student to the wrong city. Callers check campus first, exactly as
 * {@link classroomUrl} does.
 *
 * Vendored rather than fetched so a third-party outage cannot take the links
 * with it, and stale the moment a building is renumbered. To refresh: re-export
 * ss_rooms, then re-query
 * services1.arcgis.com/ze0XBzU1FXj94DJq/arcgis/rest/services/Completed_Rutgers_Building_List/FeatureServer/0
 * for BldgNum, BldgName, Lat, Long and re-join. A code that leaves the join
 * degrades to plain text, never to a wrong pin.
 */
export interface BuildingLocation {
  /** Official building name, shown to the student so the link says where it goes. */
  name: string
  lat: number
  lng: number
}

export const NB_BUILDING_LOCATIONS: Readonly<Record<string, BuildingLocation>> = {
  "1CP": { name: "1 Corporate Place", lat: 40.55046, lng: -74.45588 },
  "ABE": { name: "Rutgers Academic Building", lat: 40.50194, lng: -74.44811 },
  "ABW": { name: "Rutgers Academic Building", lat: 40.50194, lng: -74.44811 },
  "ALB": { name: "120 Albany Street", lat: 40.49633, lng: -74.44501 },
  "ARC": { name: "Allison Road Classroom Building ARC", lat: 40.52386, lng: -74.46526 },
  "ARH": { name: "Art History Hall", lat: 40.48621, lng: -74.4351 },
  "BE": { name: "Beck Hall", lat: 40.52281, lng: -74.43945 },
  "BIO": { name: "Biological Sciences Building", lat: 40.48783, lng: -74.43758 },
  "BL": { name: "Blake Hall", lat: 40.48188, lng: -74.43938 },
  "BLC": { name: "Busch Lab Center", lat: 40.52663, lng: -74.46947 },
  "BME": { name: "Biomedical Engineering Building", lat: 40.52443, lng: -74.46059 },
  "BRR": { name: "Rutgers Business School", lat: 40.5233, lng: -74.44067 },
  "BST": { name: "BEST West Residence Hall", lat: 40.52206, lng: -74.45525 },
  "BT": { name: "Bartlett Hall", lat: 40.48013, lng: -74.43772 },
  "CA": { name: "Campbell Hall", lat: 40.50546, lng: -74.45112 },
  "CBM": { name: "Center for Advanced Biotechnology & Medicine CABM", lat: 40.52398, lng: -74.46989 },
  "CCB": { name: "Chemistry & Chemical Biology", lat: 40.52433, lng: -74.46201 },
  "CCR": { name: "Center for Ceramic Research", lat: 40.5237, lng: -74.46107 },
  "CDL": { name: "Cook/Douglass Lecture Hall", lat: 40.48006, lng: -74.43611 },
  "CHF": { name: "Cattle Handling Facility", lat: 40.47503, lng: -74.43517 },
  "CI": { name: "School of Communication & Information SC&I", lat: 40.50527, lng: -74.45318 },
  "CIN": { name: "Cancer Institute of New Jersey CINJ", lat: 40.49641, lng: -74.44874 },
  "CIP": { name: "Center for Integrative Proteomics Research CIPR", lat: 40.52375, lng: -74.46913 },
  "COB": { name: "Cook Office Building", lat: 40.48011, lng: -74.4341 },
  "COR": { name: "Computing Research & Education Building CoRE", lat: 40.52138, lng: -74.46136 },
  "CRW": { name: "Corwin Lodge", lat: 40.48023, lng: -74.44186 },
  "CSB": { name: "Civic Square & Parking Deck", lat: 40.49294, lng: -74.44517 },
  "CWP": { name: "Center For Women's Programs", lat: 40.4822, lng: -74.42949 },
  "DAV": { name: "Davison Hall", lat: 40.48419, lng: -74.43746 },
  "DL": { name: "Mabel Smith Douglass Library", lat: 40.48572, lng: -74.43566 },
  "ED": { name: "Graduate School of Education Building", lat: 40.50148, lng: -74.44706 },
  "EE": { name: "Electrical Engineering Building", lat: 40.5218, lng: -74.46083 },
  "EN": { name: "School of Engineering", lat: 40.52238, lng: -74.46067 },
  "ENR": { name: "Environmental Science Building", lat: 40.47635, lng: -74.4377 },
  "EOH": { name: "Environmental & Occupational Health Sciences Institute EOHSI", lat: 40.52382, lng: -74.46831 },
  "FBO": { name: "Fiber Optic Materials Research Building", lat: 40.52356, lng: -74.46045 },
  "FG": { name: "Floriculture Greenhouses", lat: 40.48268, lng: -74.43877 },
  "FH": { name: "Frelinghuysen Hall", lat: 40.50396, lng: -74.44844 },
  "FNH": { name: "Institute for Food Nutrition & Health IFNH", lat: 40.47961, lng: -74.43496 },
  "FOR": { name: "Foran Hall", lat: 40.48056, lng: -74.43526 },
  "FS": { name: "Food Science & Nutritional Sciences West", lat: 40.47942, lng: -74.43613 },
  "GH": { name: "Center for Latino Arts and Culture", lat: 40.5042, lng: -74.45351 },
  "GTW": { name: "Gateway Transit Village", lat: 40.49724, lng: -74.44691 },
  "HC": { name: "Honors College", lat: 40.50243, lng: -74.44723 },
  "HCK": { name: "Hickman Hall", lat: 40.4848, lng: -74.43423 },
  "HH": { name: "Hardenbergh Hall", lat: 40.50469, lng: -74.44981 },
  "HLL": { name: "Hill Center for the Mathematical Sciences", lat: 40.52187, lng: -74.46242 },
  "HRL": { name: "Headlee Research Laboratories", lat: 40.47962, lng: -74.44388 },
  "HSB": { name: "Regina B. Heldrich Science Building", lat: 40.48682, lng: -74.4384 },
  "JAM": { name: "Jameson Residence Hall D", lat: 40.48516, lng: -74.43933 },
  "JLB": { name: "Janice H Levin Building", lat: 40.52364, lng: -74.43949 },
  "LAB": { name: "MGSA Visual Arts Building", lat: 40.52362, lng: -74.43216 },
  "LAF": { name: "8 Lafayette - Garage", lat: 40.50507, lng: -74.4548 },
  "LEC": { name: "Labor Education Center", lat: 40.48006, lng: -74.42746 },
  "LEV": { name: "Philip J. Levin Theater (Drama Building)", lat: 40.48563, lng: -74.43433 },
  "LH": { name: "Lipman Hall", lat: 40.48096, lng: -74.43591 },
  "LOR": { name: "Loree Classroom/Office Building", lat: 40.48329, lng: -74.43536 },
  "LSH": { name: "Lucy Stone Hall", lat: 40.52191, lng: -74.43505 },
  "LT": { name: "Little Theater", lat: 40.48108, lng: -74.44091 },
  "LTR": { name: "Livestock Research & Teaching Facility", lat: 40.47567, lng: -74.43578 },
  "MAR": { name: "Martin Hall", lat: 40.48083, lng: -74.43888 },
  "MED": { name: "RWJMS Research Tower", lat: 40.52478, lng: -74.46957 },
  "MI": { name: "Milledoler Hall", lat: 40.50103, lng: -74.44694 },
  "MK": { name: "15 Bartlett Street", lat: 40.50192, lng: -74.452 },
  "MSB": { name: "Marine and Coastal Sciences Building", lat: 40.47946, lng: -74.43716 },
  "MU": { name: "Murray Hall", lat: 40.50066, lng: -74.4466 },
  "MUS": { name: "Stephanie Morris Marryott Music Building", lat: 40.48663, lng: -74.43307 },
  "MX": { name: "Music Annex", lat: 40.48661, lng: -74.43365 },
  "NH": { name: "Nelson Biology Laboratories", lat: 40.52477, lng: -74.46472 },
  "NIH": { name: "Nicholas Music Center", lat: 40.48621, lng: -74.43406 },
  "NUR": { name: "School of Nursing SON", lat: 40.49424, lng: -74.44841 },
  "OTC": { name: "Operator Training Center", lat: 40.47297, lng: -74.43637 },
  "PH": { name: "William Levine Hall - Ernest Mario School of Pharmacy", lat: 40.52374, lng: -74.46739 },
  "PHY": { name: "Physics Lecture Hall", lat: 40.52238, lng: -74.46347 },
  "PSA": { name: "Poultry & Small Animal Research - Main Building", lat: 40.47551, lng: -74.43853 },
  "PSY": { name: "Psychology Building", lat: 40.52357, lng: -74.46616 },
  "RAB": { name: "Dr Ruth M. Adams Building", lat: 40.48742, lng: -74.43739 },
  "RC": { name: "Livingston Apartments Building B", lat: 40.52552, lng: -74.43729 },
  "RH": { name: "Round House", lat: 40.47501, lng: -74.43616 },
  "RJC": { name: "Ruth Dill Johnson Crockett Building", lat: 40.48234, lng: -74.42912 },
  "RLH": { name: "Rehearsal Hall", lat: 40.48603, lng: -74.43406 },
  "RMH": { name: "Robert E. Mortensen Hall", lat: 40.4862, lng: -74.43346 },
  "RWH": { name: "Richard Weeks Hall of Engineering", lat: 40.52435, lng: -74.45966 },
  "RWJ": { name: "RWJMS Research Building & School of Public Health", lat: 40.52357, lng: -74.47085 },
  "SAC": { name: "Rutgers Student Activities Center SAC", lat: 40.50437, lng: -74.44907 },
  "SC": { name: "Scott Hall", lat: 40.49981, lng: -74.44762 },
  "SEC": { name: "T. Alexander Pond SERC Science & Engineering Resource Center", lat: 40.52272, lng: -74.46283 },
  "SEM": { name: "Linguistics Department", lat: 40.50098, lng: -74.4483 },
  "SFH": { name: "Swine Farrowing House", lat: 40.47541, lng: -74.43587 },
  "SMH": { name: "Smithers Hall - Center of Alcohol Studies", lat: 40.52427, lng: -74.4636 },
  "SPR": { name: "1 Spring Street", lat: 40.49525, lng: -74.44488 },
  "SRN": { name: "Physics & Astronomy Building", lat: 40.52302, lng: -74.46471 },
  "SWG": { name: "School of Social Work", lat: 40.49605, lng: -74.44436 },
  "TH": { name: "Thompson Hall", lat: 40.48148, lng: -74.4399 },
  "TIL": { name: "Tillett Hall", lat: 40.52171, lng: -74.43581 },
  "VC": { name: "Voorhees Chapel", lat: 40.48658, lng: -74.43562 },
  "VD": { name: "Van Dyck Hall", lat: 40.50072, lng: -74.44794 },
  "VH": { name: "Voorhees Hall / Zimmerli Art Museum", lat: 40.50004, lng: -74.44599 },
  "VIX": { name: "Rutgers Makerspace", lat: 40.52343, lng: -74.43143 },
  "VJM": { name: "Victoria J. Mastrobuono Theater", lat: 40.48529, lng: -74.43468 },
  "WAK": { name: "Waksman Institute of Microbiology", lat: 40.52287, lng: -74.47126 },
  "WAL": { name: "Waller Hall", lat: 40.48325, lng: -74.43791 },
  "WD": { name: "Wood Lawn Mansion", lat: 40.48172, lng: -74.4332 },
  "WIL": { name: "Willets Hall", lat: 40.48431, lng: -74.43929 },
  "WL": { name: "Wright Rieman Laboratories", lat: 40.5238, lng: -74.46247 },
  "WLT": { name: "Walters Hall", lat: 40.48656, lng: -74.4349 },
  "WRC": { name: "Sonny A. Werblin Recreation Center", lat: 40.51958, lng: -74.46089 },
  "ZAM": { name: "Voorhees Hall / Zimmerli Art Museum", lat: 40.50004, lng: -74.44599 },
}
