// Writes the home's records (every CSV file in data/records/) for the whole of
// 2026, from the first school day of January up to an end date.
// Owner: D (Database and records).
//
//   npm run records:generate               end date = yesterday (local time)
//   npm run records:generate -- 2026-11-28 a fixed end date
//
// The day after the end date ("today") is left unmarked, so the warden can mark
// it live in the presentation.
//
// About the data
// - Every child, every name and every record here is INVENTED. There is no real
//   child's data in this repository.
// - The same end date always gives the same files: all randomness comes from a
//   small seeded generator (mulberry32), never from Math.random().
// - The school calendar is an approximation of the 2026 Karnataka state-school
//   calendar (Sundays, second Saturdays, the summer and Dasara vacations and
//   the main public holidays). Check it against the official circular before
//   relying on any single date.
// - About 52 children in Classes 1 to 10 of two government schools; humble,
//   everyday Karnataka names; messy class sizes; many children older than their
//   class because they started school late.
// - Attendance is about 96%. Illness comes in short episodes of fever or cold,
//   more often in the monsoon and in December and January.
// - The store follows what a home of this size uses: rice and staples bought
//   monthly at the APMC yard, medicines from the Jan Aushadhi store, a few
//   donations, food issued to the kitchen on school days.
// - Everything the presentation depends on (the four alerts at start-up, the
//   children who are off sick, the demo child, rice at minimum + 3 kg) is placed
//   relative to the end date, counted in school days, and checked at the end of
//   this script with the real rule functions. If a check fails, nothing is
//   written.

import fs from "node:fs";
import path from "node:path";
import { toCsv } from "../lib/csv";
import { addDays, daysBetween, formatDate, isDateStr, todayStr } from "../lib/dates";
import { checkAttendance, checkStock, findRepeatedIllnesses, windowStart, type DayRecord } from "../lib/rules/rules";
import { RECORDS_DIR, schoolFor } from "../db/import";

// ---------------------------------------------------------------------------
// Set-up
// ---------------------------------------------------------------------------

const END = process.argv[2] ?? addDays(todayStr(), -1);
if (!isDateStr(END) || END < "2026-02-01" || END > "2026-12-31") {
  throw new Error(`The end date must be a date in 2026 from 1 Feb (YYYY-MM-DD), got "${END}".`);
}
const TODAY = addDays(END, 1);
const YEAR_START = "2026-01-01";

/** mulberry32: a tiny seeded random number generator. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20260529);
const chance = (p: number) => rand() < p;
const between = (lo: number, hi: number) => lo + rand() * (hi - lo);
const intBetween = (lo: number, hi: number) => Math.floor(between(lo, hi + 1));
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
function shuffle<T>(xs: T[]): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

const weekday = (d: string) => new Date(`${d}T12:00:00`).getDay(); // 0 = Sunday
const month = (d: string) => Number(d.slice(5, 7));
function addMonths(d: string, n: number): string {
  const [y, m, day] = d.split("-").map(Number);
  const target = new Date(y, m - 1 + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`;
}
/** Moves a date off a Sunday (hospital OPDs are closed): to the Monday. */
const offSunday = (d: string) => (weekday(d) === 0 ? addDays(d, 1) : d);

// ---------------------------------------------------------------------------
// School calendar 2026 (Karnataka state schools, approximate)
// ---------------------------------------------------------------------------

const HOLIDAYS = new Map<string, string>([
  ["2026-01-15", "Sankranti"],
  ["2026-01-26", "Republic Day"],
  ["2026-03-19", "Ugadi"],
  ["2026-03-20", "Ramzan"],
  ["2026-04-03", "Good Friday"],
  ["2026-06-26", "Muharram"],
  ["2026-08-15", "Independence Day"],
  ["2026-08-26", "Eid Milad"],
  ["2026-09-04", "Janmashtami"],
  ["2026-09-14", "Ganesha Chaturthi"],
  ["2026-10-02", "Gandhi Jayanti"],
  ["2026-10-19", "Ayudha Puja"],
  ["2026-10-20", "Vijayadashami"],
  ["2026-11-09", "Deepavali"],
  ["2026-11-10", "Deepavali"],
  ["2026-11-27", "Kanakadasa Jayanti"],
  ["2026-12-25", "Christmas"],
]);
const VACATIONS: [string, string][] = [
  ["2026-04-11", "2026-05-28"], // summer vacation
  ["2026-10-03", "2026-10-18"], // Dasara vacation
];
// The new school year begins on 29 May 2026, after the summer vacation. Only
// each child's current class is stored, so nothing here depends on it.

function isSchoolDay(d: string): boolean {
  const wd = weekday(d);
  if (wd === 0) return false;
  const dom = Number(d.slice(8, 10));
  if (wd === 6 && dom >= 8 && dom <= 14) return false; // second Saturday
  if (HOLIDAYS.has(d)) return false;
  return !VACATIONS.some(([a, b]) => d >= a && d <= b);
}
/** First school day on or after a date. */
function schoolDayFrom(d: string): string {
  let x = d;
  while (!isSchoolDay(x)) x = addDays(x, 1);
  return x;
}

/** Every school day from 1 Jan to the end date. */
const SCHOOL_DAYS: string[] = [];
for (let d = YEAR_START; d <= END; d = addDays(d, 1)) if (isSchoolDay(d)) SCHOOL_DAYS.push(d);
const dayIndex = new Map(SCHOOL_DAYS.map((d, i) => [d, i]));
/** School days in the 30-day window the rules look at (today has no records yet). */
const WINDOW = SCHOOL_DAYS.filter((d) => d >= windowStart(TODAY));
if (WINDOW.length < 15) {
  throw new Error(`Only ${WINDOW.length} school days in the 30 days before ${TODAY}; pick an end date in term time.`);
}
/** The n-th school day back from the end of the window: w(1) is the last recorded day. */
const w = (n: number) => WINDOW[WINDOW.length - n];
const LAST3 = new Set([w(1), w(2), w(3)]);

// ---------------------------------------------------------------------------
// Children (invented)
// ---------------------------------------------------------------------------

type Status = "healthy" | "minor" | "frequent" | "ongoing";
type Child = {
  name: string;
  gender: "M" | "F";
  cls: number; // current class (after the move-up on 29 May)
  dob: string;
  admitted: string;
  status: Status;
  conditions?: string;
  medication?: string;
  remarks?: string;
  allergies?: string;
  /** How easily this child catches a cold or fever (1 = average). */
  catches: number;
  /** Weight relative to the usual for the age (a few children are thin). */
  build?: number;
  checkup?: string;
  /** Day-to-day care needs the warden should know. */
  care?: string;
};

const IRON = "Iron and folic acid, one tablet daily after lunch";
const C: Child[] = [
  // Class 1
  { name: "Yuvan Nandh", gender: "M", cls: 1, dob: "2020-03-14", admitted: "2023-08-21", status: "frequent", catches: 2.4, conditions: "Frequent colds", remarks: "Catches colds easily, especially in the rains. Warm water for bathing and a sweater at night." },
  { name: "Dhyana", gender: "F", cls: 1, dob: "2019-06-02", admitted: "2024-02-12", status: "healthy", catches: 1 },
  { name: "Ekansh Jeeth", gender: "M", cls: 1, dob: "2020-05-19", admitted: "2026-07-20", status: "healthy", catches: 1 },
  // Class 2
  { name: "Lohith", gender: "M", cls: 2, dob: "2019-01-09", admitted: "2022-11-03", status: "frequent", catches: 2.4, conditions: "Frequent cold and cough", remarks: "Seen at the Primary Health Centre in January for a wheezy cold (viral, chest clear). Steam inhalation as soon as a cold starts." },
  { name: "Bhuvan Charvik", care: "Down syndrome. Speech exercises every evening. Holds an older child's hand on the road. Tires easily; let him rest after school before study time.", gender: "M", cls: 2, dob: "2015-08-23", admitted: "2019-06-17", status: "ongoing", catches: 1.3, build: 1.04, conditions: "Down syndrome", remarks: "Thyroid test (TSH) normal in August 2026; it is checked at every review. Speech exercises every evening with the warden. Enjoys music class and notebook stitching." },
  { name: "Aanya", gender: "F", cls: 2, dob: "2018-04-27", admitted: "2021-09-06", status: "healthy", catches: 1 },
  { name: "Navya N", gender: "F", cls: 2, dob: "2019-02-15", admitted: "2023-01-16", status: "minor", catches: 1, conditions: "Mild anaemia", medication: IRON, remarks: "Haemoglobin 10.4 at the camp. Iron tablets for three months, then a repeat test." },
  { name: "Ullas", gender: "M", cls: 2, dob: "2017-03-30", admitted: "2024-06-10", status: "minor", catches: 1, build: 0.8, conditions: "Underweight for age", remarks: "Was underweight when he came and is gaining steadily. Extra egg and ragi malt every day." },
  { name: "Aarushi", gender: "F", cls: 2, dob: "2018-11-11", admitted: "2022-03-14", status: "healthy", catches: 0.9 },
  { name: "Mehanth", gender: "M", cls: 2, dob: "2018-12-05", admitted: "2025-01-20", status: "healthy", catches: 1 },
  // Class 3
  { name: "Nishanth", gender: "M", cls: 3, dob: "2017-05-08", admitted: "2020-10-12", status: "frequent", catches: 2.2, conditions: "Frequent colds", remarks: "Colds often in the monsoon. PHC review in July found nothing serious. Dry his hair and clothes after rain." },
  { name: "Sinchana", gender: "F", cls: 3, dob: "2018-01-21", admitted: "2021-02-01", status: "healthy", catches: 0.8 },
  // Class 4
  { name: "Thillothama", care: "Down syndrome. Thyroxine tablet every morning before breakfast. Needs help with bathing and buttons; walk her to and from school. Keeps calm with a fixed routine; tell her before any change.", gender: "F", cls: 4, dob: "2012-04-16", admitted: "2017-08-07", status: "ongoing", catches: 1.3, build: 1.05, conditions: "Down syndrome; hypothyroidism", medication: "Thyroxine 25 mcg, one tablet every morning before breakfast", remarks: "Thyroid blood test at every review. A resource teacher works with her at school on Tuesdays. Enjoys notebook stitching and helps in the kitchen garden." },
  { name: "Boomika Dayanandh", gender: "F", cls: 4, dob: "2016-07-03", admitted: "2020-06-22", status: "frequent", catches: 2, conditions: "Frequent colds and fevers", remarks: "Has had several colds and fevers this year. Eating well and weight is steady. PHC review if it continues." },
  { name: "Chethan K", gender: "M", cls: 4, dob: "2017-01-25", admitted: "2022-07-04", status: "healthy", catches: 1 },
  { name: "Spoorthi", gender: "F", cls: 4, dob: "2014-09-12", admitted: "2023-06-05", status: "minor", catches: 1, conditions: "Dental caries (2 teeth)", remarks: "Fillings done at the dental camp in August. Brushing twice a day." },
  { name: "Imran", gender: "M", cls: 4, dob: "2016-02-18", admitted: "2021-11-22", status: "healthy", catches: 1, build: 0.9 },
  { name: "Keerthana", gender: "F", cls: 4, dob: "2017-04-09", admitted: "2019-12-09", status: "healthy", catches: 0.9 },
  { name: "Chandrappa", gender: "M", cls: 4, dob: "2015-10-30", admitted: "2024-08-19", status: "minor", catches: 1, build: 0.82, conditions: "Underweight for age", remarks: "Thin since admission; dewormed in July. Extra egg and ragi malt every day; weight checked monthly." },
  { name: "Pavitra", gender: "F", cls: 4, dob: "2016-06-14", admitted: "2018-09-24", status: "healthy", catches: 1 },
  { name: "Ratnamma", gender: "F", cls: 4, dob: "2016-12-01", admitted: "2020-01-13", status: "minor", catches: 1, conditions: "Short sight; wears spectacles", remarks: "Spectacles from the school eye-screening programme. Sits near the board." },
  { name: "Rakshitha", gender: "F", cls: 4, dob: "2014-03-07", admitted: "2026-09-07", status: "healthy", catches: 1, build: 0.88 },
  // Class 5
  { name: "Bhavana", gender: "F", cls: 5, dob: "2015-05-22", admitted: "2019-03-11", status: "healthy", catches: 1 },
  { name: "Tejas", gender: "M", cls: 5, dob: "2016-01-04", admitted: "2020-08-17", status: "healthy", catches: 0 },
  { name: "Navya B", gender: "F", cls: 5, dob: "2015-02-27", admitted: "2018-06-04", status: "minor", catches: 1, conditions: "Mild anaemia", medication: IRON, remarks: "Haemoglobin 10.1 at the camp. Iron tablets for three months, then a repeat test." },
  { name: "Arshad", gender: "M", cls: 5, dob: "2014-08-19", admitted: "2021-06-14", status: "healthy", catches: 1, allergies: "Penicillin" },
  // Class 6
  { name: "Darshan", gender: "M", cls: 6, dob: "2014-06-25", admitted: "2018-01-29", status: "healthy", catches: 1 },
  { name: "Shabana", gender: "F", cls: 6, dob: "2015-03-16", admitted: "2020-02-03", status: "minor", catches: 1, conditions: "Dental caries (1 tooth)", remarks: "Filling done at the dental camp in August." },
  { name: "Indrajith", gender: "M", cls: 6, dob: "2012-02-08", admitted: "2022-09-12", status: "minor", catches: 0.9, conditions: "Scabies, treated", remarks: "Scabies in June, treated with lotion; all bedding in the boys' dorm washed and sun-dried. Clear since July." },
  { name: "Deeksha", gender: "F", cls: 6, dob: "2014-01-12", admitted: "2017-06-26", status: "healthy", catches: 0.9 },
  { name: "Chethan M", gender: "M", cls: 6, dob: "2014-10-03", admitted: "2019-08-05", status: "healthy", catches: 1 },
  { name: "Xavier", gender: "M", cls: 6, dob: "2013-07-27", admitted: "2026-11-16", status: "healthy", catches: 1 },
  { name: "Harshitha", gender: "F", cls: 6, dob: "2015-04-30", admitted: "2016-12-12", status: "healthy", catches: 0.8 },
  // Class 7
  { name: "Pallavi", gender: "F", cls: 7, dob: "2013-09-05", admitted: "2018-11-19", status: "minor", catches: 1, conditions: "Mild anaemia", medication: IRON, remarks: "Haemoglobin 10.6 at the camp. Iron tablets for three months, then a repeat test." },
  { name: "Kushal", gender: "M", cls: 7, dob: "2014-05-17", admitted: "2017-03-20", status: "healthy", catches: 0.9 },
  { name: "Ganavi", gender: "F", cls: 7, dob: "2011-08-28", admitted: "2021-07-12", status: "minor", catches: 0.9, conditions: "Short sight; wears spectacles", remarks: "New spectacles in August after the eye test at the camp." },
  { name: "Samarth", gender: "M", cls: 7, dob: "2013-03-22", admitted: "2016-07-11", status: "healthy", catches: 1 },
  { name: "Fathima", gender: "F", cls: 7, dob: "2014-02-02", admitted: "2019-07-01", status: "healthy", catches: 0.3 },
  { name: "Prajwal", gender: "M", cls: 7, dob: "2012-11-15", admitted: "2020-03-02", status: "healthy", catches: 0.8 },
  // Class 8
  { name: "Hemanth", care: "Hearing impairment. Check each morning that the hearing aid is on and working; spare batteries are in the office. Face him and speak clearly; do not shout.", gender: "M", cls: 8, dob: "2012-01-20", admitted: "2018-04-16", status: "ongoing", catches: 0.9, conditions: "Hearing impairment (both ears); uses a hearing aid", remarks: "Hearing aid in the right ear, from the District Disability Rehabilitation Centre. Spare batteries are kept in the office. Sits in the front row at school." },
  { name: "Sanjana", gender: "F", cls: 8, dob: "2013-02-10", admitted: "2016-05-30", status: "healthy", catches: 0 },
  { name: "Akshatha", gender: "F", cls: 8, dob: "2012-06-06", admitted: "2015-11-23", status: "minor", catches: 1, conditions: "Mild anaemia", medication: IRON, remarks: "Haemoglobin 10.8 at the camp. Iron tablets for three months, then a repeat test." },
  { name: "Pruthvi", gender: "M", cls: 8, dob: "2011-04-03", admitted: "2019-10-07", status: "healthy", catches: 0.8, checkup: "2026-07-25" },
  { name: "Monisha", gender: "F", cls: 8, dob: "2010-07-29", admitted: "2022-01-10", status: "minor", catches: 1, build: 0.88, conditions: "Dental caries (3 teeth)", remarks: "Two fillings done in August; one more at the next dental camp." },
  // Class 9
  { name: "Karthik R", gender: "M", cls: 9, dob: "2012-03-11", admitted: "2015-07-06", status: "healthy", catches: 0.8 },
  { name: "Shreya", gender: "F", cls: 9, dob: "2010-05-04", admitted: "2017-01-23", status: "healthy", catches: 0.9, checkup: "2026-07-25" },
  // Class 10
  { name: "Yashas", gender: "M", cls: 10, dob: "2011-01-28", admitted: "2015-06-15", status: "healthy", catches: 0 },
  { name: "Kishore", gender: "M", cls: 10, dob: "2010-03-19", admitted: "2016-02-08", status: "healthy", catches: 0.3 },
  { name: "Tanvi", gender: "F", cls: 10, dob: "2011-06-09", admitted: "2015-09-14", status: "healthy", catches: 0.8 },
  { name: "Varsha", gender: "F", cls: 10, dob: "2009-08-14", admitted: "2023-07-17", status: "minor", catches: 0.9, conditions: "Mild eczema on the hands", remarks: "Moisturising cream at night; uses a mild soap for washing clothes." },
  { name: "Mohan", gender: "M", cls: 10, dob: "2010-12-24", admitted: "2016-10-03", status: "healthy", catches: 0.9 },
  { name: "Mary", gender: "F", cls: 10, dob: "2011-03-01", admitted: "2018-08-13", status: "healthy", catches: 0.9, allergies: "Dust (sneezing)" },
];

const byName = new Map(C.map((c) => [c.name, c]));
const child = (name: string) => {
  const c = byName.get(name);
  if (!c) throw new Error(`No child called ${name}`);
  return c;
};
if (byName.size !== C.length) throw new Error("Two children have the same name");

const ageOn = (dob: string, on: string) => {
  const [y1, m1, d1] = dob.split("-").map(Number);
  const [y2, m2, d2] = on.split("-").map(Number);
  return y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0);
};

// Children admitted after the end date are not in the records yet.
const CHILDREN = C.filter((c) => c.admitted <= END);

// Admission numbers: GLT/<year>/<NNN>, NNN a running register number. Many
// earlier numbers belong to children who have since left the home.
const admissionNo = new Map<Child, string>();
{
  let n = 2;
  for (const c of [...C].sort((a, b) => a.admitted.localeCompare(b.admitted))) {
    n += intBetween(1, 3);
    admissionNo.set(c, `GLT/${c.admitted.slice(0, 4)}/${String(n).padStart(3, "0")}`);
  }
}
const adm = (c: Child) => admissionNo.get(c)!;

const dorm = (c: Child) => {
  const small = ageOn(c.dob, TODAY) <= 9 || c.name === "Bhuvan Charvik";
  if (c.gender === "M") return small ? "Small boys' room" : "Boys' dorm";
  return small ? "Small girls' room" : "Girls' dorm";
};

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------

type Illness = "Fever" | "Cold and cough";
type Absence = { reason: "Unwell" | "Doctor's appointment" | "Special care"; illness: Illness | null; planted: boolean };
const ILLNESS_ID: Record<Illness, number> = { Fever: 1, "Cold and cough": 2 };

const absences = new Map<Child, Map<string, Absence>>(CHILDREN.map((c) => [c, new Map()]));
const activeDays = (c: Child) => SCHOOL_DAYS.filter((d) => d >= c.admitted);

function plant(name: string, date: string, illness: Illness | null) {
  const c = child(name);
  if (!isSchoolDay(date) || date > END || date < c.admitted) throw new Error(`Cannot plant an absence for ${name} on ${date}`);
  absences.get(c)!.set(date, { reason: illness ? "Unwell" : "Doctor's appointment", illness, planted: true });
}

/** True when three absences for the same illness fall inside 30 days, unless all three were planted on purpose. */
function repeatsIllness(c: Child, illness: Illness): boolean {
  const days = [...absences.get(c)!.entries()].filter(([, a]) => a.illness === illness).sort(([a], [b]) => a.localeCompare(b));
  for (let i = 0; i + 2 < days.length; i++) {
    if (daysBetween(days[i][0], days[i + 2][0]) < 30 && !(days[i][1].planted && days[i + 1][1].planted && days[i + 2][1].planted)) return true;
  }
  return false;
}

function windowRecords(c: Child, extra?: DayRecord): DayRecord[] {
  const out: DayRecord[] = [];
  for (const d of WINDOW) {
    if (d < c.admitted) continue;
    const a = absences.get(c)!.get(d);
    out.push({ date: d, status: a ? "absent" : "present", illnessId: a?.illness ? ILLNESS_ID[a.illness] : null });
  }
  if (extra) out.push(extra);
  return out;
}

// --- The three children with disabilities: next consultation and past visits.
const CONSULTATIONS: { name: string; next: string; note: string }[] = [
  { name: "Thillothama", next: addDays(TODAY, -5), note: "Paediatric and thyroid review, Indira Gandhi Institute of Child Health, Bengaluru" },
  { name: "Hemanth", next: offSunday(addDays(TODAY, 6)), note: "Audiology review and hearing-aid check, ENT department, District Hospital" },
  { name: "Bhuvan Charvik", next: offSunday(addDays(TODAY, 42)), note: "Paediatric and thyroid review, Indira Gandhi Institute of Child Health, Bengaluru" },
];
for (const k of CONSULTATIONS) {
  if (weekday(k.next) === 0) k.next = addDays(k.next, -1); // overdue date: the Saturday before
  // Reviews are every 13 weeks; on a school day the child misses school.
  for (let d = addDays(k.next, -91); d >= YEAR_START; d = addDays(d, -91)) {
    let visit = offSunday(d);
    if (LAST3.has(visit)) visit = addDays(visit, -7);
    if (isSchoolDay(visit) && visit <= END && visit >= child(k.name).admitted) plant(k.name, visit, null);
  }
}

// --- Special care days: a therapy session or a day kept at the home for care.
// Only children with care needs get this reason. Kept before the 30-day window.
const SPECIAL_CARE_DAYS: [string, string][] = [
  ["Thillothama", "2026-02-18"],
  ["Thillothama", "2026-07-15"],
  ["Thillothama", "2026-09-23"],
  ["Bhuvan Charvik", "2026-03-11"],
  ["Bhuvan Charvik", "2026-08-19"],
];
for (const [name, date] of SPECIAL_CARE_DAYS) {
  const c = child(name);
  if (!c.care) throw new Error(`${name} has no care needs, so cannot be absent for special care`);
  if (date >= windowStart(TODAY) || !isSchoolDay(date) || date > END) continue;
  absences.get(c)!.set(date, { reason: "Special care", illness: null, planted: true });
}

// --- Planted state in the 30-day window (counted back from the end date).
// Repeated-illness alert: fever three times.
plant("Bhavana", w(13), "Fever");
plant("Bhavana", w(12), "Fever");
plant("Bhavana", w(6), "Fever");
// Demo child: fever twice, not on consecutive days, and present on the last 3 days.
plant("Darshan", w(12), "Fever");
plant("Darshan", w(5), "Fever");
// Low attendance: two colds and two fevers, never three of one illness.
plant("Boomika Dayanandh", w(12), "Cold and cough");
plant("Boomika Dayanandh", w(11), "Cold and cough");
plant("Boomika Dayanandh", w(8), "Fever");
plant("Boomika Dayanandh", w(5), "Fever");
// Off sick right now (the last three school days).
plant("Yuvan Nandh", w(1), "Cold and cough");
plant("Chethan M", w(2), "Fever");
plant("Chethan M", w(1), "Fever");
plant("Aanya", w(3), "Cold and cough");
plant("Aanya", w(2), "Cold and cough");
plant("Imran", w(2), "Cold and cough");
plant("Pavitra", w(1), "Fever");
const SICK_NOW = ["Yuvan Nandh", "Chethan M", "Aanya", "Imran", "Pavitra"];
const NO_RANDOM_IN_WINDOW = new Set(["Bhavana", "Darshan", "Boomika Dayanandh", ...SICK_NOW].map(child));

// --- Past health cases, resolved, whose absences are in the register.
type CaseRow = { name: string; illness: Illness; status: string; opened: string; updated: string; notes: string };
const CASES: CaseRow[] = [];
// Each has its own story: two were opened by the manager by hand after one bad
// spell of illness, one by the repeated-illness rule.
const PAST_CASES: { name: string; illness: Illness; days: string[]; opened: string; updated: string; notes: string }[] = [
  {
    name: "Lohith",
    illness: "Cold and cough",
    days: ["2026-01-12", "2026-01-13"],
    opened: "2026-01-13",
    updated: "2026-01-21",
    notes: "Cold with a wheezy cough at night. Taken to the Primary Health Centre, Hosakote on 13 Jan: viral cold, chest clear. Steam inhalation and warm clothes at night; better within a week.",
  },
  {
    name: "Nishanth",
    illness: "Cold and cough",
    days: ["2026-07-06", "2026-07-07", "2026-07-21"],
    opened: "2026-07-21",
    updated: "2026-08-04",
    notes: "Raised by the attendance rule in the rains. PHC on 22 Jul: viral, chest clear. Hair and clothes dried well after getting wet; well by the end of July.",
  },
  {
    name: "Arshad",
    illness: "Fever",
    days: ["2026-09-07", "2026-09-08"],
    opened: "2026-09-08",
    updated: "2026-09-12",
    notes: "High fever that did not come down with paracetamol. Blood test at the PHC on 9 Sep: negative for dengue and malaria. Viral fever; rest and fluids (not penicillin: he is allergic). Back at school on 10 Sep.",
  },
];
for (const pc of PAST_CASES) {
  if (pc.days.some((d) => d >= windowStart(TODAY))) continue; // too recent for this end date
  for (const d of pc.days) plant(pc.name, d, pc.illness);
  CASES.push({ name: pc.name, illness: pc.illness, status: "resolved", opened: pc.opened, updated: pc.updated <= END ? pc.updated : END, notes: pc.notes });
}
{
  const opened = w(6);
  const updated = WINDOW[WINDOW.length - 5];
  const test = offSunday(addDays(TODAY, 2));
  CASES.push({
    name: "Bhavana",
    illness: "Fever",
    status: "scheduled",
    opened,
    updated,
    notes: `Fever on and off. Blood test booked at the Primary Health Centre, Hosakote for ${formatDate(test)}.`,
  });
}

// --- Everyday illness: short episodes of fever or cold, more in the rains.
const season = (d: string) => {
  const m = month(d);
  if (m >= 6 && m <= 8) return 2.1; // monsoon
  if (m === 12 || m === 1) return 1.7;
  if (m === 2) return 1.1;
  if (m >= 3 && m <= 5) return 0.6;
  return 0.9;
};
const BASE_RATE = 0.0115; // chance per school day that an episode starts, for an average child

function windowOk(c: Child): boolean {
  const recs = windowRecords(c);
  return findRepeatedIllnesses(recs, TODAY).length === 0 && !checkAttendance(recs, TODAY).fires;
}

for (const c of CHILDREN) {
  const days = activeDays(c);
  const mine = absences.get(c)!;
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    if (!chance(BASE_RATE * c.catches * season(d))) continue;
    const r = rand();
    const len = r < 0.5 ? 1 : r < 0.88 ? 2 : 3;
    const illness: Illness = chance(0.6) ? "Cold and cough" : "Fever";
    // A three-day episode is a fever that turns into a cold.
    const illnesses: Illness[] = len === 3 ? ["Fever", "Fever", "Cold and cough"] : Array(len).fill(illness);
    const span = days.slice(i, i + len);
    if (span.length < len) continue;
    // Consecutive school days only, all free.
    if (span.some((x, j) => j > 0 && dayIndex.get(x)! !== dayIndex.get(span[j - 1])! + 1)) continue;
    if (span.some((x) => mine.has(x) || LAST3.has(x) || (NO_RANDOM_IN_WINDOW.has(c) && x >= WINDOW[0]))) continue;
    span.forEach((x, j) => mine.set(x, { reason: "Unwell", illness: illnesses[j], planted: false }));
    const bad =
      repeatsIllness(c, "Fever") || repeatsIllness(c, "Cold and cough") || (span[len - 1] >= WINDOW[0] && !windowOk(c));
    if (bad) span.forEach((x) => mine.delete(x));
    else i += len + 3; // a few days' gap before the next one
  }
}

// ---------------------------------------------------------------------------
// Checks: exactly the planted alerts, and the demo flow works
// ---------------------------------------------------------------------------

function fail(msg: string): never {
  throw new Error(`Generated records do not match the plan: ${msg}`);
}

for (const c of CHILDREN) {
  const recs = windowRecords(c);
  const repeated = findRepeatedIllnesses(recs, TODAY);
  const att = checkAttendance(recs, TODAY);
  if (c.name === "Bhavana") {
    if (repeated.length !== 1 || repeated[0].illnessId !== ILLNESS_ID.Fever || repeated[0].count !== 3) fail("Bhavana should have fever exactly 3 times");
    if (att.fires) fail("Bhavana should not have low attendance");
  } else if (c.name === "Boomika Dayanandh") {
    if (repeated.length) fail("Boomika Dayanandh should not repeat an illness 3 times");
    if (!att.belowPct || att.absentInARow) fail(`Boomika Dayanandh should be below 85% (is ${att.pct}%), not 3 in a row`);
  } else {
    if (repeated.length) fail(`${c.name} has 3 absences for one illness in the window`);
    if (att.fires) fail(`${c.name} trips the low-attendance rule (${att.pct}%, ${att.consecutiveAbsences} in a row)`);
  }
}
{
  // Demo flow 1: Darshan absent with fever today -> repeated illness, nothing else.
  const sid = child("Darshan");
  const recs = windowRecords(sid);
  if (recs.filter((r) => r.illnessId === ILLNESS_ID.Fever).length !== 2) fail("Darshan should have exactly 2 fevers in the window");
  if (recs.filter((r) => r.status === "absent").length !== 2) fail("Darshan should have no other absences in the window");
  if ([w(1), w(2), w(3)].some((d) => absences.get(sid)!.has(d))) fail("Darshan should be present on the last 3 days");
  const after = windowRecords(sid, { date: TODAY, status: "absent", illnessId: ILLNESS_ID.Fever });
  const hit = findRepeatedIllnesses(after, TODAY);
  if (hit.length !== 1 || hit[0].count !== 3) fail("marking Darshan absent with fever today should be his third fever");
  if (checkAttendance(after, TODAY).fires) fail("marking Darshan absent today should not trip low attendance");
}
{
  const sickNow = CHILDREN.filter((c) => [...LAST3].some((d) => absences.get(c)!.has(d))).map((c) => c.name);
  if (sickNow.sort().join() !== [...SICK_NOW].sort().join()) fail(`absent in the last 3 days: ${sickNow.join(", ")}`);
}

// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------

type Category = "Food" | "Medicine" | "Hygiene" | "Household" | "Stationery";
type Entry = { date: string; item: string; type: "in" | "out"; quantity: number; expiry: string | null; note: string; by: string };
type Ev = { on: string; type: "in" | "out"; qty: number; note: string };
type ItemSpec = {
  name: string;
  category: Category;
  unit: string;
  min: number;
  /** Quantities are whole multiples of this. */
  step: number;
  /** Purchases are whole multiples of this (bags, boxes, cartons). */
  pack: number;
  /** Regular issues: every `every` days (at least), `perDay` used per calendar day. */
  every?: number;
  perDay?: number;
  /** Monthly purchases (need-based) in these months, on the first school day from `buyDay`. */
  buyMonths?: number[];
  expiryMonths?: number;
  opening?: number;
  events?: Ev[];
  /** Planted end balance. */
  endAt?: number;
};

const ALL_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MANAGER = "sunitha";
const WARDEN = "manjunatha";
const SOURCE: Record<Category, { note: string; buyDay: number }> = {
  Food: { note: "Monthly purchase, APMC yard, Hosakote", buyDay: 3 },
  Medicine: { note: "Purchase, Jan Aushadhi store, Hosakote", buyDay: 6 },
  Hygiene: { note: "Monthly purchase, wholesale shop, Hosakote", buyDay: 10 },
  Household: { note: "Purchase, wholesale shop, Hosakote", buyDay: 10 },
  Stationery: { note: "Purchase, stationery shop, Hosakote", buyDay: 5 },
};
const ISSUE_NOTE: Record<Category, string> = {
  Food: "Issued to kitchen",
  Medicine: "Issued from sick room",
  Hygiene: "Issued to dorms",
  Household: "Issued to dorms",
  Stationery: "Issued for school",
};

const SHG = "Donation, buckets and mugs from a self-help group";
const ITEMS: ItemSpec[] = [
  // Food: issued to the kitchen; rice, dal, oil and ragi every school day.
  { name: "Rice (Sona Masoori)", category: "Food", unit: "kg", min: 55, step: 1, pack: 25, every: 1, perDay: 17, buyMonths: ALL_MONTHS, expiryMonths: 9, endAt: 58,
    events: [
      { on: "2026-02-16", type: "in", qty: 150, note: "Donation in kind, rice bags from a church group" },
      { on: "2026-08-17", type: "in", qty: 200, note: "Donation in kind, rice bags from a church group" },
    ] },
  { name: "Ragi flour", category: "Food", unit: "kg", min: 15, step: 0.5, pack: 5, every: 1, perDay: 3.5, buyMonths: ALL_MONTHS, expiryMonths: 3 },
  { name: "Toor dal", category: "Food", unit: "kg", min: 12, step: 0.5, pack: 5, every: 1, perDay: 2.5, buyMonths: ALL_MONTHS, expiryMonths: 9 },
  { name: "Bombay rava", category: "Food", unit: "kg", min: 8, step: 0.5, pack: 5, every: 3, perDay: 1.5, buyMonths: ALL_MONTHS, expiryMonths: 4 },
  { name: "Avalakki (poha)", category: "Food", unit: "kg", min: 6, step: 0.5, pack: 5, every: 3, perDay: 1.2, buyMonths: ALL_MONTHS, expiryMonths: 4 },
  { name: "Wheat atta", category: "Food", unit: "kg", min: 10, step: 1, pack: 10, every: 3, perDay: 1.8, buyMonths: ALL_MONTHS, expiryMonths: 3 },
  { name: "Sugar", category: "Food", unit: "kg", min: 6, step: 0.5, pack: 5, every: 2, perDay: 0.8, buyMonths: ALL_MONTHS, expiryMonths: 12 },
  { name: "Jaggery", category: "Food", unit: "kg", min: 3, step: 0.5, pack: 5, every: 7, perDay: 0.4, buyMonths: ALL_MONTHS, expiryMonths: 6 },
  { name: "Sunflower oil", category: "Food", unit: "L", min: 8, step: 0.5, pack: 15, every: 1, perDay: 1.2, buyMonths: ALL_MONTHS, expiryMonths: 9 },
  { name: "Salt", category: "Food", unit: "kg", min: 4, step: 0.5, pack: 5, every: 7, perDay: 0.35, buyMonths: ALL_MONTHS, expiryMonths: 24 },
  { name: "Tamarind", category: "Food", unit: "kg", min: 2, step: 0.25, pack: 2, every: 7, perDay: 0.15, buyMonths: ALL_MONTHS, expiryMonths: 12 },
  { name: "Sambar powder", category: "Food", unit: "kg", min: 2, step: 0.25, pack: 1, every: 7, perDay: 0.12, buyMonths: ALL_MONTHS, expiryMonths: 6 },
  { name: "Chilli powder", category: "Food", unit: "kg", min: 1, step: 0.25, pack: 1, every: 7, perDay: 0.07, buyMonths: ALL_MONTHS, expiryMonths: 9 },
  { name: "Mustard seeds", category: "Food", unit: "kg", min: 1, step: 0.25, pack: 1, every: 14, perDay: 0.05, buyMonths: ALL_MONTHS, expiryMonths: 12 },
  { name: "Tea powder", category: "Food", unit: "kg", min: 1, step: 0.25, pack: 1, every: 7, perDay: 0.2, buyMonths: ALL_MONTHS, expiryMonths: 12 },
  { name: "Groundnuts", category: "Food", unit: "kg", min: 3, step: 0.5, pack: 5, every: 7, perDay: 0.3, buyMonths: ALL_MONTHS, expiryMonths: 4 },
  // Medicine: issued from the sick room when a child is ill (see below), and the regular tablets.
  { name: "Paracetamol syrup (250 mg/5 ml)", category: "Medicine", unit: "bottle", min: 4, step: 1, pack: 5, buyMonths: ALL_MONTHS, expiryMonths: 24 },
  { name: "Paracetamol tablets (strip of 10)", category: "Medicine", unit: "strip", min: 5, step: 1, pack: 10, buyMonths: ALL_MONTHS, expiryMonths: 24 },
  { name: "ORS sachets", category: "Medicine", unit: "sachet", min: 20, step: 1, pack: 25, every: 30, perDay: 0.12, buyMonths: ALL_MONTHS, expiryMonths: 24 },
  { name: "Cetirizine tablets (strip of 10)", category: "Medicine", unit: "strip", min: 3, step: 1, pack: 5, buyMonths: ALL_MONTHS, expiryMonths: 24 },
  { name: "Cough syrup", category: "Medicine", unit: "bottle", min: 3, step: 1, pack: 5, buyMonths: ALL_MONTHS, expiryMonths: 18 },
  { name: "Iron and folic acid tablets (strip of 10)", category: "Medicine", unit: "strip", min: 4, step: 1, pack: 10, every: 7, perDay: 0.43, buyMonths: ALL_MONTHS, expiryMonths: 24 },
  { name: "Thyroxine 25 mcg (strip of 10)", category: "Medicine", unit: "strip", min: 3, step: 1, pack: 5, every: 10, perDay: 0.1, buyMonths: ALL_MONTHS, expiryMonths: 24 },
  { name: "Povidone-iodine solution", category: "Medicine", unit: "bottle", min: 2, step: 1, pack: 2, every: 21, perDay: 0.05, buyMonths: [1, 4, 7, 10], expiryMonths: 24 },
  { name: "Calamine lotion", category: "Medicine", unit: "bottle", min: 2, step: 1, pack: 2, every: 21, perDay: 0.05, buyMonths: [2, 5, 8, 11], expiryMonths: 24 },
  { name: "Bandage rolls", category: "Medicine", unit: "roll", min: 5, step: 1, pack: 10, every: 14, perDay: 0.14, buyMonths: [1, 3, 6, 9, 11], expiryMonths: 36 },
  // Hygiene: issued to the dorms every week or two.
  { name: "Bath soap", category: "Hygiene", unit: "pcs", min: 40, step: 1, pack: 10, every: 7, perDay: 2.6, buyMonths: ALL_MONTHS, endAt: 24 },
  { name: "Washing soap bars", category: "Hygiene", unit: "pcs", min: 20, step: 1, pack: 10, every: 7, perDay: 1.7, buyMonths: ALL_MONTHS },
  { name: "Detergent powder", category: "Hygiene", unit: "kg", min: 5, step: 1, pack: 5, every: 7, perDay: 0.6, buyMonths: ALL_MONTHS },
  { name: "Toothpaste (150 g)", category: "Hygiene", unit: "tube", min: 12, step: 1, pack: 12, every: 14, perDay: 0.7, buyMonths: ALL_MONTHS },
  { name: "Toothbrushes", category: "Hygiene", unit: "pcs", min: 15, step: 1, pack: 12, every: 14, perDay: 0.5, buyMonths: ALL_MONTHS },
  { name: "Coconut oil", category: "Hygiene", unit: "L", min: 2, step: 0.5, pack: 5, every: 7, perDay: 0.2, buyMonths: ALL_MONTHS },
  { name: "Sanitary pads (pack of 8)", category: "Hygiene", unit: "pack", min: 10, step: 1, pack: 10, every: 14, perDay: 0.5, buyMonths: ALL_MONTHS },
  { name: "Phenyl", category: "Hygiene", unit: "L", min: 3, step: 1, pack: 5, every: 7, perDay: 0.3, buyMonths: ALL_MONTHS },
  { name: "Toilet cleaner", category: "Hygiene", unit: "bottle", min: 3, step: 1, pack: 6, every: 7, perDay: 0.25, buyMonths: ALL_MONTHS },
  { name: "Mosquito coils", category: "Hygiene", unit: "box", min: 3, step: 1, pack: 5, every: 7, perDay: 0.25, buyMonths: ALL_MONTHS },
  // Household: bought rarely; buckets and slippers when school reopens, blankets in November.
  { name: "Plastic buckets", category: "Household", unit: "pcs", min: 5, step: 1, pack: 1, opening: 16,
    events: [
      { on: "2026-02-16", type: "out", qty: 2, note: "Issued to dorms" },
      { on: "2026-06-01", type: "in", qty: 10, note: "" },
      { on: "2026-06-02", type: "out", qty: 20, note: "Issued to dorms" },
      { on: "2026-06-15", type: "in", qty: 12, note: SHG },
      { on: "2026-09-21", type: "out", qty: 2, note: "Issued to dorms" },
    ] },
  { name: "Plastic mugs", category: "Household", unit: "pcs", min: 5, step: 1, pack: 1, opening: 20,
    events: [
      { on: "2026-06-15", type: "in", qty: 15, note: SHG },
      { on: "2026-06-16", type: "out", qty: 12, note: "Issued to dorms" },
      { on: "2026-08-10", type: "out", qty: 3, note: "Issued to dorms" },
      { on: "2026-11-16", type: "out", qty: 3, note: "Issued to dorms" },
    ] },
  { name: "Steel plates", category: "Household", unit: "pcs", min: 10, step: 1, pack: 1, opening: 60,
    events: [
      { on: "2026-03-02", type: "out", qty: 4, note: "Issued to kitchen" },
      { on: "2026-06-01", type: "in", qty: 20, note: "" },
      { on: "2026-06-02", type: "out", qty: 6, note: "Issued to kitchen" },
      { on: "2026-09-01", type: "out", qty: 3, note: "Issued to kitchen" },
      { on: "2026-11-02", type: "out", qty: 4, note: "Issued to kitchen" },
    ] },
  { name: "Steel tumblers", category: "Household", unit: "pcs", min: 10, step: 1, pack: 1, opening: 55,
    events: [
      { on: "2026-02-02", type: "out", qty: 5, note: "Issued to kitchen" },
      { on: "2026-06-01", type: "in", qty: 15, note: "" },
      { on: "2026-06-02", type: "out", qty: 8, note: "Issued to kitchen" },
      { on: "2026-10-21", type: "out", qty: 4, note: "Issued to kitchen" },
    ] },
  { name: "Brooms", category: "Household", unit: "pcs", min: 3, step: 1, pack: 5, every: 14, perDay: 0.15, buyMonths: [2, 4, 6, 8, 10] },
  { name: "Coconut-stick brooms", category: "Household", unit: "pcs", min: 3, step: 1, pack: 5, every: 14, perDay: 0.15, buyMonths: [1, 3, 5, 7, 9, 11] },
  { name: "Bedsheets", category: "Household", unit: "pcs", min: 10, step: 1, pack: 1, opening: 30,
    events: [
      { on: "2026-02-02", type: "out", qty: 4, note: "Issued to dorms" },
      { on: "2026-06-01", type: "in", qty: 40, note: "" },
      { on: "2026-06-02", type: "out", qty: 45, note: "Issued to dorms" },
    ] },
  { name: "Blankets", category: "Household", unit: "pcs", min: 10, step: 1, pack: 1, opening: 22,
    events: [
      { on: "2026-01-05", type: "out", qty: 3, note: "Issued to dorms" },
      { on: "2026-11-02", type: "in", qty: 50, note: "" },
      { on: "2026-11-03", type: "out", qty: 52, note: "Issued to dorms" },
    ] },
  { name: "Floor mats", category: "Household", unit: "pcs", min: 5, step: 1, pack: 1, opening: 25,
    events: [
      { on: "2026-06-01", type: "in", qty: 20, note: "" },
      { on: "2026-06-02", type: "out", qty: 18, note: "Issued to dorms" },
    ] },
  { name: "Slippers (pairs)", category: "Household", unit: "pair", min: 10, step: 1, pack: 1, opening: 20,
    events: [
      { on: "2026-06-01", type: "in", qty: 55, note: "" },
      { on: "2026-06-02", type: "out", qty: 52, note: "Issued to dorms" },
      { on: "2026-09-01", type: "out", qty: 6, note: "Issued to dorms" },
      { on: "2026-11-02", type: "out", qty: 4, note: "Issued to dorms" },
    ] },
  // Stationery: issued for school; notebooks in bulk when school reopens.
  { name: "Notebooks (long size)", category: "Stationery", unit: "pcs", min: 40, step: 1, pack: 50, every: 14, perDay: 1, buyMonths: ALL_MONTHS,
    events: [
      { on: "2026-01-05", type: "out", qty: 60, note: "Issued for school" },
      { on: "2026-06-01", type: "in", qty: 100, note: "Donation in kind, notebooks from a school kit drive" },
      { on: "2026-06-02", type: "out", qty: 300, note: "Issued for school" },
    ] },
  { name: "Ball pens", category: "Stationery", unit: "pcs", min: 20, step: 1, pack: 50, every: 14, perDay: 1.8, buyMonths: ALL_MONTHS },
  { name: "Pencils (box of 10)", category: "Stationery", unit: "box", min: 5, step: 1, pack: 10, every: 14, perDay: 0.2, buyMonths: ALL_MONTHS },
  { name: "Erasers", category: "Stationery", unit: "pcs", min: 20, step: 1, pack: 50, every: 14, perDay: 1, buyMonths: ALL_MONTHS },
  { name: "Chart paper", category: "Stationery", unit: "pcs", min: 10, step: 1, pack: 25, every: 21, perDay: 0.5, buyMonths: ALL_MONTHS },
  { name: "Notebook binding thread", category: "Stationery", unit: "roll", min: 2, step: 1, pack: 5, every: 14, perDay: 0.07, buyMonths: ALL_MONTHS },
];

// Medicines go out when a child falls ill: on the first day of each episode.
const medicineOut = new Map<string, Map<string, number>>(); // item -> date -> qty
const addMed = (item: string, date: string, qty: number) => {
  const m = medicineOut.get(item) ?? new Map<string, number>();
  m.set(date, (m.get(date) ?? 0) + qty);
  medicineOut.set(item, m);
};
for (const c of CHILDREN) {
  const mine = absences.get(c)!;
  for (const [d, a] of [...mine.entries()].sort(([x], [y]) => x.localeCompare(y))) {
    if (!a.illness) continue;
    const prev = SCHOOL_DAYS[dayIndex.get(d)! - 1];
    if (prev && mine.get(prev)?.illness) continue; // same episode
    if (a.illness === "Fever") {
      addMed(ageOn(c.dob, d) < 10 ? "Paracetamol syrup (250 mg/5 ml)" : "Paracetamol tablets (strip of 10)", d, 1);
      if (chance(0.4)) addMed("ORS sachets", d, 4);
    } else {
      if (chance(0.6)) addMed("Cough syrup", d, 1);
      if (chance(0.5)) addMed("Cetirizine tablets (strip of 10)", d, 1);
    }
  }
}

const roundTo = (q: number, step: number) => Math.max(step, Math.round(q / step) * step);
const roundUp = (q: number, step: number) => Math.ceil(q / step - 1e-9) * step;

/** A school day on or after `d`, if it is not after the end date. */
const eventDay = (d: string) => {
  const x = schoolDayFrom(d);
  return x <= END ? x : null;
};

// The paracetamol syrup bought last came as a donation that expires soon.
const SYRUP = "Paracetamol syrup (250 mg/5 ml)";
const SYRUP_DONATION = { date: SCHOOL_DAYS[SCHOOL_DAYS.length - 22], expiry: addDays(TODAY, 20), leave: 6 };

const entries: Entry[] = [];
for (const spec of ITEMS) {
  const outs: { date: string; qty: number; note: string }[] = [];
  const issueNote = ISSUE_NOTE[spec.category];

  // Regular issues.
  if (spec.every && spec.perDay) {
    const dates: string[] = [];
    for (let d = schoolDayFrom(YEAR_START); d <= addDays(END, 70); d = schoolDayFrom(addDays(d, spec.every))) dates.push(d);
    for (let i = 0; i < dates.length && dates[i] <= END; i++) {
      const d = dates[i];
      const gap = daysBetween(d, dates[i + 1]);
      const holidays = (spec.category === "Food" || spec.category === "Hygiene") && gap >= spec.every + 5;
      const days = spec.category === "Food" || spec.category === "Hygiene" ? gap : Math.min(gap, spec.every);
      const monsoon = spec.name === "Mosquito coils" && month(d) >= 6 && month(d) <= 9 ? 1.6 : 1;
      outs.push({ date: d, qty: roundTo(spec.perDay * days * monsoon * between(0.88, 1.12), spec.step), note: holidays ? `${issueNote} for the holidays` : issueNote });
    }
  }
  for (const [d, q] of medicineOut.get(spec.name) ?? []) outs.push({ date: d, qty: q, note: issueNote });
  const ins: { date: string; qty: number; note: string; expiry?: string }[] = [];
  for (const ev of spec.events ?? []) {
    const d = eventDay(ev.on);
    if (!d) continue;
    if (ev.type === "out") outs.push({ date: d, qty: ev.qty, note: ev.note });
    else ins.push({ date: d, qty: ev.qty, note: ev.note || SOURCE[spec.category].note });
  }
  outs.sort((a, b) => a.date.localeCompare(b.date));

  // Purchase days.
  const stopBuying = spec.name === SYRUP ? SYRUP_DONATION.date : "9999";
  const buyDays = (spec.buyMonths ?? [])
    .map((m) => schoolDayFrom(`2026-${String(m).padStart(2, "0")}-${String(SOURCE[spec.category].buyDay).padStart(2, "0")}`))
    .filter((d) => d > SCHOOL_DAYS[0] && d <= END && d < stopBuying);
  const needBetween = (from: string, to: string) => outs.filter((o) => o.date >= from && o.date < to).reduce((s, o) => s + o.qty, 0);
  const cushion = () => roundUp(spec.min * between(1.4, 1.8), spec.step);

  // Opening stock count on the first school day.
  const first = SCHOOL_DAYS[0];
  const opening = spec.opening ?? roundUp(needBetween(first, buyDays[0] ?? addDays(END, 1)) + cushion(), spec.step);
  const expiry = (date: string, months: number) => addDays(addMonths(date, months), -intBetween(0, 20));
  entries.push({ date: first, item: spec.name, type: "in", quantity: opening, expiry: spec.expiryMonths ? expiry(first, Math.max(2, Math.round(spec.expiryMonths * 0.7))) : null, note: "Opening stock count", by: MANAGER });

  let balance = opening;
  const balanceBefore = (d: string) => {
    let b = opening;
    for (const e of entries) if (e.item === spec.name && e.date < d && e.note !== "Opening stock count") b += e.type === "in" ? e.quantity : -e.quantity;
    for (const o of outs) if (o.date >= first && o.date < d) b -= o.qty;
    return b;
  };
  for (const ins1 of ins) {
    entries.push({ date: ins1.date, item: spec.name, type: "in", quantity: ins1.qty, expiry: spec.expiryMonths ? expiry(ins1.date, spec.expiryMonths) : null, note: ins1.note, by: MANAGER });
  }
  buyDays.forEach((p, k) => {
    const next = buyDays[k + 1] ?? (spec.name === SYRUP ? SYRUP_DONATION.date : addDays(END, 1));
    const last = k === buyDays.length - 1 && spec.endAt !== undefined;
    balance = balanceBefore(p);
    const want = needBetween(p, next) + (last ? spec.endAt! : cushion()) - balance;
    if (want <= 0 && !last) return;
    const qty = Math.max(spec.pack, roundUp(want, spec.pack));
    entries.push({ date: p, item: spec.name, type: "in", quantity: qty, expiry: spec.expiryMonths ? expiry(p, spec.expiryMonths) : null, note: SOURCE[spec.category].note, by: MANAGER });
  });

  if (spec.name === SYRUP) {
    const d = SYRUP_DONATION.date;
    const qty = Math.max(SYRUP_DONATION.leave, needBetween(d, addDays(END, 1)) + SYRUP_DONATION.leave - balanceBefore(d));
    entries.push({ date: d, item: spec.name, type: "in", quantity: qty, expiry: SYRUP_DONATION.expiry, note: "Donation in kind, paracetamol syrup from a clinic in Hosakote", by: MANAGER });
  }

  // Land a planted end balance exactly: take the extra out with the last few issues.
  if (spec.endAt !== undefined) {
    let extra = balanceBefore(addDays(END, 1)) - spec.endAt;
    if (extra < 0) fail(`${spec.name} cannot reach its planted balance`);
    for (let i = outs.length - 1; i >= 0 && extra > 0; i--) {
      const add = Math.min(extra, Math.max(spec.step, roundTo(outs[i].qty * 0.15, spec.step)));
      outs[i].qty += add;
      extra -= add;
    }
    if (extra > 0) fail(`${spec.name}: could not land on ${spec.endAt}`);
  }
  for (const o of outs) entries.push({ date: o.date, item: spec.name, type: "out", quantity: o.qty, expiry: null, note: o.note, by: WARDEN });
}

// In date order; on the same day, deliveries before issues.
const itemOrder = new Map(ITEMS.map((s, i) => [s.name, i]));
entries.sort((a, b) => a.date.localeCompare(b.date) || (a.type === b.type ? 0 : a.type === "in" ? -1 : 1) || itemOrder.get(a.item)! - itemOrder.get(b.item)!);

// Replay the register: never negative; at the end exactly the planted stock alerts.
{
  const bal = new Map<string, number>();
  const newest = new Map<string, string>();
  for (const e of entries) {
    const b = (bal.get(e.item) ?? 0) + (e.type === "in" ? e.quantity : -e.quantity);
    if (b < -1e-9) fail(`${e.item} goes below zero on ${e.date}`);
    bal.set(e.item, b);
    if (e.type === "in" && e.expiry) newest.set(e.item, e.expiry);
  }
  const low: string[] = [];
  const expiring: string[] = [];
  for (const s of ITEMS) {
    const check = checkStock({ balance: bal.get(s.name)!, minLevel: s.min, expiryDate: newest.get(s.name) ?? null }, TODAY);
    if (check.low) low.push(s.name);
    if (check.expiring) expiring.push(s.name);
  }
  if (low.join() !== "Bath soap") fail(`low stock: ${low.join(", ")}`);
  if (expiring.join() !== SYRUP) fail(`expiring stock: ${expiring.join(", ")}`);
  if (bal.get("Rice (Sona Masoori)") !== 58) fail(`rice ends at ${bal.get("Rice (Sona Masoori)")}`);
}

// ---------------------------------------------------------------------------
// Health records
// ---------------------------------------------------------------------------

const CAMP = "2026-07-11"; // yearly health camp at the home (second Saturday)
const HEIGHT: Record<"M" | "F", number[]> = {
  // Typical height (cm) by age 5..17, a little under the IAP charts.
  M: [108, 114, 120, 125, 130, 135, 140, 145, 151, 157, 162, 165, 167],
  F: [107, 113, 119, 124, 129, 135, 141, 146, 149, 151, 152, 153, 154],
};
const WEIGHT: Record<"M" | "F", number[]> = {
  M: [17, 19, 21, 23, 25.5, 28, 31, 34.5, 39, 44, 48, 52, 54],
  F: [16.5, 18.5, 20.5, 22.5, 25, 28, 32, 36, 39.5, 42, 44, 45, 46],
};
const BLOOD = shuffle([
  ...Array(18).fill("O+"), ...Array(15).fill("B+"), ...Array(11).fill("A+"), ...Array(3).fill("AB+"), "O-", "B-",
]);
const HEALTHY_REMARKS = [
  "Healthy. Vaccinations up to date.",
  "Normal growth. No complaints.",
  "Healthy. Dewormed at the camp.",
  "No problems found at the camp.",
  "Healthy. Eyes and teeth checked; all fine.",
  "Growing well. No complaints.",
];
const healthRows: (string | number | null)[][] = [];
let bloodIndex = 0;
for (const c of CHILDREN) {
  const consult = CONSULTATIONS.find((k) => k.name === c.name);
  const checked = c.admitted < CAMP && CAMP <= END;
  const blood = checked || c.admitted < "2026-01-01" ? BLOOD[bloodIndex++ % BLOOD.length] : "Not known";
  let height: number | null = null;
  let weight: number | null = null;
  const checkup = checked ? (c.checkup && c.checkup <= END ? c.checkup : CAMP) : null;
  if (checkup) {
    const age = Math.min(17, Math.max(5, ageOn(c.dob, checkup)));
    const ds = c.conditions?.startsWith("Down syndrome") ?? false;
    height = Math.round((HEIGHT[c.gender][age - 5] - (ds ? 9 : 0) + between(-4, 4)) * 10) / 10;
    weight = Math.round(WEIGHT[c.gender][age - 5] * (c.build ?? between(0.9, 1.05)) * between(0.95, 1.04) * 10) / 10;
  }
  let remarks = c.remarks ?? (checkup ? pick(HEALTHY_REMARKS) : "");
  if (!checkup) {
    const joined = formatDate(c.admitted).replace(/^\d+ /, "");
    remarks = `Joined in ${joined}, after the yearly camp. Check-up and blood group test at the next camp.`;
  }
  healthRows.push([
    adm(c),
    blood,
    height,
    weight,
    checkup,
    c.status,
    c.conditions ?? "",
    c.allergies ?? (checkup ? "None known" : "Not known"),
    c.medication ?? "",
    remarks,
    consult?.next ?? null,
    consult?.note ?? "",
  ]);
}
if (CHILDREN.filter((c) => c.status === "ongoing").length !== 3) fail("there should be exactly 3 ongoing records");

// ---------------------------------------------------------------------------
// Activities
// ---------------------------------------------------------------------------

type ActivityDef = {
  name: string;
  kind: string;
  schedule: string;
  place: string;
  ledBy: string;
  members: string[];
  mandatory?: boolean;
  purpose?: string;
  /** Everyone joined on this day (or on their admission, if later). */
  since?: string;
};
const ACTIVITIES: ActivityDef[] = [
  { name: "Kabaddi", kind: "Sport", schedule: "Tue and Thu, 5 to 6 pm", place: "School ground, Government High School", ledBy: "PE teacher, Government High School",
    members: ["Hemanth", "Pruthvi", "Prajwal", "Indrajith", "Yashas"] },
  { name: "Throwball", kind: "Sport", schedule: "Mon and Wed, 5 to 6 pm", place: "Home courtyard", ledBy: "PE teacher, GHPS",
    members: ["Akshatha", "Sanjana", "Fathima", "Pallavi"] },
  { name: "Carnatic music", kind: "Music", schedule: "Saturday, 3 to 4.30 pm", place: "Prayer hall", ledBy: "Visiting music teacher",
    members: ["Harshitha", "Navya B", "Bhuvan Charvik", "Bhavana"] },
  { name: "Rangoli", kind: "Art", schedule: "Sunday, 7 to 8 am", place: "Front yard", ledBy: "Volunteers from a women's self-help group",
    members: ["Ratnamma", "Keerthana", "Spoorthi"] },
  { name: "Tailoring", kind: "Skill", schedule: "Saturday, 10 am to 12 noon", place: "Sewing room", ledBy: "Tailoring teacher (volunteer)",
    members: ["Ganavi", "Monisha", "Varsha", "Tanvi", "Akshatha"] },
  { name: "Notebook stitching", kind: "Skill", schedule: "Wed and Fri, 4.30 to 5.30 pm", place: "Study hall", ledBy: "Warden",
    members: ["Thillothama", "Bhuvan Charvik", "Spoorthi", "Ullas"] },
  // Mandatory: so the children Hemanth lives and studies with can talk with him.
  { name: "Sign language (Kannada and English)", kind: "Skill", schedule: "Saturday and Sunday, 10 to 11 am", place: "Prayer hall",
    ledBy: "Mr. Jagadish Devamanya", mandatory: true, since: "2026-07-04",
    purpose: "For communicating with Hemanth. Mandatory for Hemanth, his classmates and the boys in his dorm.",
    members: CHILDREN.filter((c) => c.name === "Hemanth" || c.cls === child("Hemanth").cls || (c.gender === "M" && dorm(c) === dorm(child("Hemanth")))).map((c) => c.name) },
];
const memberRows: (string | number | null)[][] = [];
for (const a of ACTIVITIES) {
  for (const name of a.members) {
    const c = child(name);
    if (a.since) {
      memberRows.push([a.name, adm(c), c.admitted > a.since ? c.admitted : a.since]);
      continue;
    }
    // Joined at the start of a school year: June 2024, June 2025 or June 2026.
    const year = Math.max(Number(c.admitted.slice(0, 4)) + 1, pick([2024, 2025, 2025, 2026]));
    const joined = schoolDayFrom(`${Math.min(year, 2026)}-06-${String(intBetween(8, 26)).padStart(2, "0")}`);
    memberRows.push([a.name, adm(c), joined <= END ? joined : c.admitted]);
  }
}

// ---------------------------------------------------------------------------
// Write the files
// ---------------------------------------------------------------------------

const order = [...CHILDREN].sort((a, b) => a.cls - b.cls || adm(a).localeCompare(adm(b)));
const files: Record<string, string> = {
  "staff.csv": toCsv(["username", "full_name", "role", "initial_password"], [
    ["sunitha", "Sunitha Prakash", "manager", "Sunitha@123"],
    ["manjunatha", "Manjunatha B", "warden", "Manju@123"],
  ]),
  "children.csv": toCsv(
    ["admission_no", "name", "gender", "date_of_birth", "class", "dorm", "school", "admitted_on", "care_needs"],
    order.map((c) => [adm(c), c.name, c.gender, c.dob, `Class ${c.cls}`, dorm(c), schoolFor(`Class ${c.cls}`), c.admitted, c.care ?? ""]),
  ),
  "health_records.csv": toCsv(
    ["admission_no", "blood_group", "height_cm", "weight_kg", "last_checkup", "status", "conditions", "allergies", "medication", "remarks", "next_consultation", "consultation_note"],
    order.map((c) => healthRows.find((r) => r[0] === adm(c))!),
  ),
  "absence_reasons.csv": toCsv(["reason", "is_medical"], [["Unwell", "yes"], ["Doctor's appointment", "no"], ["Special care", "no"]]),
  "illnesses.csv": toCsv(["illness"], [["Fever"], ["Cold and cough"]]),
  "attendance.csv": toCsv(
    ["date", "admission_no", "status", "reason", "illness", "entered_by"],
    SCHOOL_DAYS.flatMap((d) =>
      order
        .filter((c) => c.admitted <= d)
        .map((c) => {
          const a = absences.get(c)!.get(d);
          return [d, adm(c), a ? "absent" : "present", a?.reason ?? "", a?.illness ?? "", WARDEN];
        }),
    ),
  ),
  "stock_items.csv": toCsv(["item", "category", "unit", "minimum_level"], ITEMS.map((s) => [s.name, s.category, s.unit, s.min])),
  "stock_entries.csv": toCsv(
    ["date", "item", "type", "quantity", "expiry_date", "note", "entered_by"],
    entries.map((e) => [e.date, e.item, e.type, e.quantity, e.expiry, e.note, e.by]),
  ),
  "health_cases.csv": toCsv(
    ["admission_no", "illness", "status", "opened_on", "updated_on", "notes"],
    CASES.map((k) => [adm(child(k.name)), k.illness, k.status, k.opened, k.updated, k.notes]),
  ),
  "activities.csv": toCsv(
    ["activity", "kind", "schedule", "place", "led_by", "mandatory", "purpose"],
    ACTIVITIES.map((a) => [a.name, a.kind, a.schedule, a.place, a.ledBy, a.mandatory ? "yes" : "no", a.purpose ?? ""]),
  ),
  "activity_members.csv": toCsv(["activity", "admission_no", "joined_on"], memberRows),
};

fs.mkdirSync(RECORDS_DIR, { recursive: true });
for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(RECORDS_DIR, name), text);

// Summary.
const rows = SCHOOL_DAYS.reduce((n, d) => n + CHILDREN.filter((c) => c.admitted <= d).length, 0);
const absent = CHILDREN.reduce((n, c) => n + absences.get(c)!.size, 0);
const perChild = CHILDREN.map((c) => absences.get(c)!.size);
console.log(`Records written to ${path.relative(process.cwd(), RECORDS_DIR)} for 1 Jan to ${formatDate(END)} (today: ${formatDate(TODAY)}).`);
console.log(`  ${CHILDREN.length} children, ${SCHOOL_DAYS.length} school days, ${rows} attendance rows, ${(100 - (100 * absent) / rows).toFixed(1)}% present.`);
console.log(`  Absent days per child: min ${Math.min(...perChild)}, max ${Math.max(...perChild)}, ${perChild.filter((n) => n === 0).length} with none.`);
console.log(`  ${ITEMS.length} store items, ${entries.length} stock entries, ${CASES.length} health cases, ${ACTIVITIES.length} activities.`);
console.log(`  Off sick in the last 3 school days: ${SICK_NOW.join(", ")}.`);
