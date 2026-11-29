// Tests the rules against a real (in-memory) database, including the home's
// records loaded from data/records, and the two flows shown in the presentation.
// Owner: B2.
//
// The records are made by scripts/generate-records.ts up to an end date, and
// "today" in these tests is the day after it, read from the records themselves,
// so the tests still hold after the records are generated again on another day.

import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { RECORDS_DIR, SCHOOLS, importRecords } from "../../db/import";
import { readCsv } from "../csv";
import { addDays } from "../dates";
import { createEmptyDb, type DB } from "../db";
import type { Alert } from "../types";
import { runItemRules, runStudentRules } from "./engine";

const LAST_DAY = readCsv(path.join(RECORDS_DIR, "attendance.csv")).reduce((max, r) => (r.date > max ? r.date : max), "");
const TODAY = addDays(LAST_DAY, 1);
const NAMES = {
  demoChild: "Darshan", // fever twice in the last 30 days; the demo marks the third
  feverCaseChild: "Bhavana", // fever 3 times already; case scheduled
  lowAttendanceChild: "Boomika Dayanandh",
  rice: "Rice (Sona Masoori)",
  riceStart: 58,
  riceMinimum: 55,
};

let db: DB;

const idOf = (table: "students" | "inventory_items" | "illnesses" | "absence_reasons", name: string) =>
  (db.prepare(`SELECT id FROM ${table} WHERE name = ?`).get(name) as { id: number }).id;
const count = (sql: string, ...params: unknown[]) => (db.prepare(sql).get(...params) as { n: number }).n;
const activeAlerts = () =>
  db
    .prepare(
      `SELECT a.rule, a.status, COALESCE(s.name, i.name) AS subject FROM alerts a
         LEFT JOIN students s ON s.id = a.student_id LEFT JOIN inventory_items i ON i.id = a.item_id
        WHERE a.status <> 'resolved' ORDER BY a.rule, subject`,
    )
    .all();
const activeAlertsFor = (key: string) =>
  db.prepare("SELECT * FROM alerts WHERE dedupe_key = ? AND status <> 'resolved'").all(key) as Alert[];

/** Marks a child absent: unwell with an illness, or at a doctor's appointment when illness is null. */
function markAbsent(studentId: number, date: string, illness: string | null = "Fever") {
  const reason = idOf("absence_reasons", illness ? "Unwell" : "Doctor's appointment");
  db.prepare(
    `INSERT INTO attendance (student_id, date, status, reason_id, illness_id) VALUES (?, ?, 'absent', ?, ?)
     ON CONFLICT (student_id, date) DO UPDATE SET status = 'absent', reason_id = excluded.reason_id, illness_id = excluded.illness_id`,
  ).run(studentId, date, reason, illness ? idOf("illnesses", illness) : null);
}

function resolve(alertId: number, on: string) {
  db.prepare("UPDATE alerts SET status = 'resolved', resolved_at = ? WHERE id = ?").run(`${on}T10:00:00.000Z`, alertId);
}

beforeEach(() => {
  db = createEmptyDb();
  importRecords(db, RECORDS_DIR, TODAY);
});

describe("the home's records", () => {
  it("loads 52 children in Classes 1 to 10, 52 store items and 2 staff logins", () => {
    expect(count("SELECT COUNT(*) AS n FROM students")).toBe(52);
    expect(count("SELECT COUNT(DISTINCT class_name) AS n FROM students")).toBe(10);
    expect(count("SELECT COUNT(*) AS n FROM inventory_items")).toBe(52);
    expect(count("SELECT COUNT(*) AS n FROM users")).toBe(2);
  });

  it("has uneven classes, like a real home", () => {
    const sizes = (db.prepare("SELECT COUNT(*) AS n FROM students GROUP BY class_name").all() as { n: number }[]).map((r) => r.n);
    expect(Math.min(...sizes)).toBeLessThanOrEqual(2);
    expect(Math.max(...sizes)).toBeGreaterThanOrEqual(9);
  });

  it("has one health record for every child, across all four health groups", () => {
    expect(count("SELECT COUNT(*) AS n FROM health_records")).toBe(52);
    const groups = db.prepare("SELECT status, COUNT(*) AS n FROM health_records GROUP BY status ORDER BY status").all();
    expect(groups).toEqual([
      { status: "frequent", n: 4 },
      { status: "healthy", n: 32 },
      { status: "minor", n: 13 },
      { status: "ongoing", n: 3 },
    ]);
  });

  it("has exactly three children with a specialist consultation planned", () => {
    expect(count("SELECT COUNT(*) AS n FROM health_records WHERE next_consultation IS NOT NULL")).toBe(3);
    expect(count("SELECT COUNT(*) AS n FROM health_records WHERE next_consultation IS NOT NULL AND consultation_note = ''")).toBe(0);
  });

  it("marks the three children with a disability for special care, and only they are absent for it", () => {
    expect(count("SELECT COUNT(*) AS n FROM students WHERE care_needs <> ''")).toBe(3);
    expect(
      count(
        `SELECT COUNT(*) AS n FROM attendance a JOIN absence_reasons r ON r.id = a.reason_id JOIN students s ON s.id = a.student_id
          WHERE r.name = 'Special care' AND s.care_needs = ''`,
      ),
    ).toBe(0);
  });

  it("gives every child a unique admission number", () => {
    expect(count("SELECT COUNT(DISTINCT admission_no) AS n FROM students")).toBe(52);
  });

  it("has three absence reasons and two illnesses", () => {
    expect((db.prepare("SELECT name FROM absence_reasons ORDER BY name").all() as { name: string }[]).map((r) => r.name)).toEqual([
      "Doctor's appointment",
      "Special care",
      "Unwell",
    ]);
    expect((db.prepare("SELECT name FROM illnesses ORDER BY name").all() as { name: string }[]).map((r) => r.name)).toEqual(["Cold and cough", "Fever"]);
  });

  it("starts with exactly four alerts to review", () => {
    expect(activeAlerts()).toEqual([
      { rule: "expiring_stock", status: "open", subject: "Paracetamol syrup (250 mg/5 ml)" },
      { rule: "low_attendance", status: "open", subject: NAMES.lowAttendanceChild },
      { rule: "low_stock", status: "open", subject: "Bath soap" },
      { rule: "repeated_illness", status: "open", subject: NAMES.feverCaseChild },
    ]);
  });

  it("has past health cases that were resolved, and one that is scheduled and linked to its alert", () => {
    const cases = db
      .prepare(
        `SELECT s.name, i.name AS illness, c.status FROM health_cases c
           JOIN students s ON s.id = c.student_id JOIN illnesses i ON i.id = c.illness_id ORDER BY c.id`,
      )
      .all() as { name: string; illness: string; status: string }[];
    expect(cases.filter((c) => c.status === "resolved").length).toBeGreaterThanOrEqual(2);
    expect(cases.filter((c) => c.status !== "resolved")).toEqual([{ name: NAMES.feverCaseChild, illness: "Fever", status: "scheduled" }]);
    expect(count("SELECT COUNT(*) AS n FROM health_cases WHERE status = 'scheduled' AND alert_id IS NOT NULL")).toBe(1);
  });

  it("has rice 3 kg above its minimum", () => {
    expect(db.prepare("SELECT balance, min_level FROM inventory_items WHERE name = ?").get(NAMES.rice)).toEqual({
      balance: NAMES.riceStart,
      min_level: NAMES.riceMinimum,
    });
  });

  it("loads seven activities, each with a few children, one of them mandatory", () => {
    const rows = db
      .prepare("SELECT a.name, COUNT(m.student_id) AS n FROM activities a LEFT JOIN activity_members m ON m.activity_id = a.id GROUP BY a.id")
      .all() as { name: string; n: number }[];
    expect(rows).toHaveLength(7);
    for (const r of rows) expect(r.n).toBeGreaterThanOrEqual(3);
    expect(db.prepare("SELECT name, led_by FROM activities WHERE mandatory = 1").all()).toEqual([
      { name: "Sign language (Kannada and English)", led_by: "Mr. Jagadish Devamanya" },
    ]);
  });

  it("stops the import on a bad record", () => {
    const other = createEmptyDb();
    expect(() => importRecords(other, "/nonexistent-folder", TODAY)).toThrow();
  });

  it("sends Classes 1 to 7 to the primary school and 8 to 10 to the high school", () => {
    const rows = db.prepare("SELECT DISTINCT class_name, school FROM students").all() as { class_name: string; school: string }[];
    for (const r of rows) expect(r.school).toBe(Number(r.class_name.replace("Class ", "")) <= 7 ? SCHOOLS[0] : SCHOOLS[1]);
  });

  it("only records attendance on school days: no Sundays, second Saturdays, holidays or vacations", () => {
    const dates = (db.prepare("SELECT DISTINCT date FROM attendance").all() as { date: string }[]).map((r) => r.date);
    expect(dates[0] < "2026-01-10").toBe(true); // the whole year, from January
    for (const d of dates) {
      const day = new Date(`${d}T12:00:00`);
      expect(day.getDay()).not.toBe(0);
      if (day.getDay() === 6) expect(day.getDate() < 8 || day.getDate() > 14).toBe(true);
    }
    for (const holiday of ["2026-01-26", "2026-05-01", "2026-08-15", "2026-10-02"]) expect(dates).not.toContain(holiday);
  });
});

describe("flow 1: the third fever absence", () => {
  it("raises a critical alert and opens a new health case", () => {
    const child = idOf("students", NAMES.demoChild);
    markAbsent(child, TODAY);
    const created = runStudentRules(db, child, TODAY);

    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ rule: "repeated_illness", severity: "critical" });
    expect(created[0].message).toBe("Darshan was absent for fever 3 times in the last 30 days (limit: 3). A doctor's visit is recommended.");
    const cases = db.prepare("SELECT status, alert_id FROM health_cases WHERE student_id = ? ORDER BY id").all(child);
    expect(cases).toEqual([{ status: "open", alert_id: created[0].id }]);
  });

  it("does not raise the alert twice when attendance is saved again", () => {
    const child = idOf("students", NAMES.demoChild);
    markAbsent(child, TODAY);
    runStudentRules(db, child, TODAY);
    expect(runStudentRules(db, child, TODAY)).toEqual([]);
    expect(activeAlertsFor(`illness:${child}:${idOf("illnesses", "Fever")}`)).toHaveLength(1);
  });

  it("does not raise it again for the same absences after the manager resolves it", () => {
    const child = idOf("students", NAMES.demoChild);
    markAbsent(child, TODAY);
    const [alert] = runStudentRules(db, child, TODAY);
    resolve(alert.id, TODAY);
    expect(runStudentRules(db, child, TODAY)).toEqual([]);
  });

  it("raises it again when there is a new absence after it was resolved", () => {
    const child = idOf("students", NAMES.demoChild);
    markAbsent(child, TODAY);
    const [alert] = runStudentRules(db, child, TODAY);
    resolve(alert.id, TODAY);

    const tomorrow = addDays(TODAY, 1);
    markAbsent(child, tomorrow);
    expect(runStudentRules(db, child, tomorrow).map((a) => a.rule)).toContain("repeated_illness");
    // The case opened today is still open, so a second one is not created.
    expect(count("SELECT COUNT(*) AS n FROM health_cases WHERE student_id = ?", child)).toBe(1);
  });

  it("does nothing for a different illness", () => {
    const child = idOf("students", NAMES.demoChild);
    markAbsent(child, TODAY, "Cold and cough");
    expect(runStudentRules(db, child, TODAY)).toEqual([]);
  });
});

describe("low attendance", () => {
  /** A child with no absences in the last 40 days. */
  const fullAttendanceChild = () =>
    (
      db
        .prepare(
          `SELECT id FROM students WHERE id NOT IN
             (SELECT student_id FROM attendance WHERE status = 'absent' AND date >= ?) ORDER BY id LIMIT 1`,
        )
        .get(addDays(TODAY, -40)) as { id: number }
    ).id;

  it("fires on the third absence in a row", () => {
    const child = fullAttendanceChild();
    markAbsent(child, addDays(TODAY, -2), null);
    markAbsent(child, addDays(TODAY, -1), null);
    expect(runStudentRules(db, child, addDays(TODAY, -1))).toEqual([]);

    markAbsent(child, TODAY, null);
    const created = runStudentRules(db, child, TODAY);
    expect(created.map((a) => a.rule)).toEqual(["low_attendance"]);
    expect(created[0].message).toContain("3 school days in a row");
  });

  it("stays quiet for 7 days after the manager resolves it, then fires again", () => {
    const child = idOf("students", NAMES.lowAttendanceChild);
    const [seeded] = activeAlertsFor(`attendance:${child}`);
    resolve(seeded.id, TODAY);

    expect(runStudentRules(db, child, addDays(TODAY, 3))).toEqual([]);
    expect(runStudentRules(db, child, addDays(TODAY, 7)).map((a) => a.rule)).toEqual(["low_attendance"]);
  });
});

describe("flow 2: stock", () => {
  const stockOut = (itemId: number, quantity: number) =>
    db.prepare("INSERT INTO stock_transactions (item_id, type, quantity, date) VALUES (?, 'out', ?, ?)").run(itemId, quantity, TODAY);

  it("raises a low-stock warning when rice drops below its minimum", () => {
    const rice = idOf("inventory_items", NAMES.rice);
    stockOut(rice, 5); // 58 -> 53, minimum 55
    const created = runItemRules(db, rice, TODAY);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ rule: "low_stock", severity: "warning" });
    expect(created[0].message).toBe("Rice (Sona Masoori): 53 kg left, below the minimum of 55 kg.");
  });

  it("does not warn while rice is still at or above its minimum", () => {
    const rice = idOf("inventory_items", NAMES.rice);
    stockOut(rice, 3); // 58 -> 55
    expect(runItemRules(db, rice, TODAY)).toEqual([]);
  });

  it("does not raise the low-stock warning twice", () => {
    const rice = idOf("inventory_items", NAMES.rice);
    stockOut(rice, 5);
    runItemRules(db, rice, TODAY);
    stockOut(rice, 1);
    expect(runItemRules(db, rice, TODAY)).toEqual([]);
  });

  it("the database refuses a stock-out larger than the balance", () => {
    const rice = idOf("inventory_items", NAMES.rice);
    expect(() => stockOut(rice, 500)).toThrow(/CHECK constraint failed/);
    expect(db.prepare("SELECT balance FROM inventory_items WHERE id = ?").get(rice)).toEqual({ balance: NAMES.riceStart });
  });

  it("writes plural units correctly", () => {
    const soap = idOf("inventory_items", "Bath soap");
    const paracetamol = idOf("inventory_items", "Paracetamol syrup (250 mg/5 ml)");
    const messages = (db.prepare("SELECT message FROM alerts WHERE item_id IN (?, ?) ORDER BY id").all(soap, paracetamol) as {
      message: string;
    }[]).map((r) => r.message);
    expect(messages.some((m) => /^Bath soap: \d+ pcs left, below the minimum of \d+ pcs\.$/.test(m))).toBe(true);
    expect(messages.some((m) => /^Paracetamol syrup \(250 mg\/5 ml\): the current stock expires in \d+ days \(.+\)\.$/.test(m))).toBe(true);
  });
});

describe("database constraints", () => {
  it("refuses a second attendance row for the same child and day", () => {
    const child = (db.prepare("SELECT student_id AS id FROM attendance WHERE date = ? LIMIT 1").get(LAST_DAY) as { id: number }).id;
    const insert = () => db.prepare("INSERT INTO attendance (student_id, date, status) VALUES (?, ?, 'present')").run(child, LAST_DAY);
    expect(insert).toThrow(/UNIQUE constraint failed/);
  });

  it("refuses an absence without a reason", () => {
    const insert = () => db.prepare("INSERT INTO attendance (student_id, date, status) VALUES (3, ?, 'absent')").run(TODAY);
    expect(insert).toThrow(/CHECK constraint failed/);
  });

  it("refuses a second active alert with the same key", () => {
    const child = idOf("students", NAMES.lowAttendanceChild);
    const insert = () =>
      db
        .prepare(
          `INSERT INTO alerts (rule, severity, student_id, message, dedupe_key, trigger_date, created_at)
           VALUES ('low_attendance', 'warning', ?, 'x', ?, ?, ?)`,
        )
        .run(child, `attendance:${child}`, TODAY, TODAY);
    expect(insert).toThrow(/UNIQUE constraint failed/);
  });

  it("gives Boomika Dayanandh an attendance below 85% in the 30-day window", () => {
    const rows = db
      .prepare("SELECT status FROM attendance WHERE student_id = ? AND date >= ? AND date <= ?")
      .all(idOf("students", NAMES.lowAttendanceChild), addDays(TODAY, -29), TODAY) as { status: string }[];
    const pct = (100 * rows.filter((r) => r.status === "present").length) / rows.length;
    expect(pct).toBeLessThan(85);
  });
});
