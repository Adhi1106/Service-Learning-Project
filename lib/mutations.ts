// Writes that create or change records: children, health records, health
// cases opened by hand, and store items.
// Owner: B1 (Backend: Login, Permissions & APIs), on top of D's schema.
//
// Every function takes the database as its first argument so it can be tested
// against an in-memory database. The API routes check the input with Zod and
// the user's role first, then call one of these.

import type { DB } from "./db";
import { runItemRules } from "./rules/engine";
import type { BloodGroup, HealthStatus, Item } from "./types";

/** A refusal the API route turns into an error response (404 or 409). */
export class MutationError extends Error {
  constructor(
    message: string,
    public status: 400 | 404 | 409,
  ) {
    super(message);
    this.name = "MutationError";
  }
}

/** Only the given keys of an object (named SQL parameters must all be used). */
function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const k of keys) out[k] = obj[k];
  return out;
}

// Kept in ./types so the browser forms can use the list too.
export { BLOOD_GROUPS, type BloodGroup } from "./types";

// --- Children ----------------------------------------------------------------

export type StudentFields = {
  name: string;
  gender: "M" | "F";
  dob: string;
  className: string;
  room: string;
  school: string;
  admittedOn: string;
  admissionNo: string;
  /** Day-to-day care needs; empty for most children. */
  careNeeds?: string;
};

export type NewHealth = {
  bloodGroup: BloodGroup;
  status: HealthStatus;
  conditions?: string;
  allergies?: string;
  medication?: string;
};

/** The next admission number: GLT/<year>/<highest number so far + 1, three digits>. */
export function nextAdmissionNo(db: DB, year: number): string {
  const rows = db.prepare("SELECT admission_no FROM students").all() as { admission_no: string }[];
  let max = 0;
  for (const r of rows) {
    const n = Number(/(\d+)\s*$/.exec(r.admission_no)?.[1] ?? 0);
    if (n > max) max = n;
  }
  return `GLT/${year}/${String(max + 1).padStart(3, "0")}`;
}

function checkAdmissionNoFree(db: DB, admissionNo: string, exceptId?: number): void {
  const row = db.prepare("SELECT id FROM students WHERE admission_no = ?").get(admissionNo) as { id: number } | undefined;
  if (row && row.id !== exceptId) throw new MutationError(`Admission number ${admissionNo} is already used.`, 409);
}

/** Adds a child, with a health record (a blank one if none is given). */
export function createStudent(
  db: DB,
  input: Omit<StudentFields, "admissionNo"> & { admissionNo?: string | null; health?: NewHealth | null },
): { id: number; admissionNo: string } {
  return db.transaction(() => {
    const admissionNo = input.admissionNo?.trim() || nextAdmissionNo(db, Number(input.admittedOn.slice(0, 4)));
    checkAdmissionNoFree(db, admissionNo);
    const info = db
      .prepare(
        "INSERT INTO students (admission_no, name, gender, dob, class_name, room, school, admitted_on, care_needs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(admissionNo, input.name, input.gender, input.dob, input.className, input.room, input.school, input.admittedOn, input.careNeeds?.trim() ?? "");
    const id = Number(info.lastInsertRowid);
    const h = input.health;
    db.prepare(
      `INSERT INTO health_records (student_id, blood_group, height_cm, weight_kg, last_checkup, status, conditions, allergies, medication, remarks)
       VALUES (?, ?, NULL, NULL, NULL, ?, ?, ?, ?, '')`,
    ).run(id, h?.bloodGroup ?? "Not known", h?.status ?? "healthy", h?.conditions ?? "", h?.allergies ?? "", h?.medication ?? "");
    return { id, admissionNo };
  })();
}

const STUDENT_COLUMNS: Record<keyof StudentFields, string> = {
  name: "name",
  gender: "gender",
  dob: "dob",
  className: "class_name",
  room: "room",
  school: "school",
  admittedOn: "admitted_on",
  admissionNo: "admission_no",
  careNeeds: "care_needs",
};

/** Changes any of a child's details. */
export function updateStudent(db: DB, id: number, changes: Partial<StudentFields>): void {
  const current = db.prepare("SELECT id, dob, admitted_on FROM students WHERE id = ?").get(id) as
    | { id: number; dob: string; admitted_on: string }
    | undefined;
  if (!current) throw new MutationError("That child does not exist.", 404);
  if (changes.admissionNo !== undefined) checkAdmissionNoFree(db, changes.admissionNo, id);

  const dob = changes.dob ?? current.dob;
  const admittedOn = changes.admittedOn ?? current.admitted_on;
  if (admittedOn < dob) throw new MutationError("The admission date cannot be before the date of birth.", 400);

  const keys = (Object.keys(changes) as (keyof StudentFields)[]).filter((k) => changes[k] !== undefined);
  if (keys.length === 0) return;
  const sets = keys.map((k) => `${STUDENT_COLUMNS[k]} = @${k}`).join(", ");
  db.prepare(`UPDATE students SET ${sets} WHERE id = @id`).run({ ...pick(changes, keys), id });
}

export type HealthFields = {
  bloodGroup: BloodGroup;
  heightCm: number | null;
  weightKg: number | null;
  lastCheckup: string | null;
  status: HealthStatus;
  conditions: string;
  allergies: string;
  medication: string;
  remarks: string;
  /** Next specialist consultation (date) and what or where it is. */
  nextConsultation?: string | null;
  consultationNote?: string;
};

/** Writes a child's health record, creating it if there is none. */
export function upsertHealthRecord(db: DB, studentId: number, h: HealthFields): void {
  if (!db.prepare("SELECT 1 FROM students WHERE id = ?").get(studentId)) throw new MutationError("That child does not exist.", 404);
  db.prepare(
    `INSERT INTO health_records (student_id, blood_group, height_cm, weight_kg, last_checkup, status, conditions, allergies, medication, remarks, next_consultation, consultation_note)
     VALUES (@studentId, @bloodGroup, @heightCm, @weightKg, @lastCheckup, @status, @conditions, @allergies, @medication, @remarks, @nextConsultation, @consultationNote)
     ON CONFLICT (student_id) DO UPDATE SET
       blood_group = excluded.blood_group, height_cm = excluded.height_cm, weight_kg = excluded.weight_kg,
       last_checkup = excluded.last_checkup, status = excluded.status, conditions = excluded.conditions,
       allergies = excluded.allergies, medication = excluded.medication, remarks = excluded.remarks,
       next_consultation = excluded.next_consultation, consultation_note = excluded.consultation_note`,
  ).run({ studentId, ...h, nextConsultation: h.nextConsultation ?? null, consultationNote: h.consultationNote ?? "" });
}

// --- Health cases --------------------------------------------------------------

/** Opens a health case by hand (an injury, a doctor's referral), without an alert. */
export function openHealthCase(
  db: DB,
  input: { studentId: number; illnessId?: number | null; reason?: string | null; notes?: string | null },
): { id: number } {
  const student = db.prepare("SELECT name FROM students WHERE id = ?").get(input.studentId) as { name: string } | undefined;
  if (!student) throw new MutationError("That child does not exist.", 404);
  const reason = input.illnessId ? "" : (input.reason ?? "").trim();
  if (!input.illnessId && !reason) throw new MutationError("Choose the illness, or write what happened.", 400);

  let label = reason;
  if (input.illnessId) {
    const illness = db.prepare("SELECT name FROM illnesses WHERE id = ?").get(input.illnessId) as { name: string } | undefined;
    if (!illness) throw new MutationError("That illness does not exist.", 404);
    label = illness.name;
  }
  const open = input.illnessId
    ? db.prepare("SELECT 1 FROM health_cases WHERE student_id = ? AND illness_id = ? AND status <> 'resolved'").get(input.studentId, input.illnessId)
    : db
        .prepare("SELECT 1 FROM health_cases WHERE student_id = ? AND lower(reason) = lower(?) AND status <> 'resolved'")
        .get(input.studentId, reason);
  if (open) throw new MutationError(`An open case for ${label} already exists for ${student.name}.`, 409);

  const now = new Date().toISOString();
  const info = db
    .prepare(
      "INSERT INTO health_cases (student_id, illness_id, reason, status, notes, alert_id, created_at, updated_at) VALUES (?, ?, ?, 'open', ?, NULL, ?, ?)",
    )
    .run(input.studentId, input.illnessId ?? null, reason, input.notes?.trim() ?? "", now, now);
  return { id: Number(info.lastInsertRowid) };
}

const CASE_STEPS = ["open", "scheduled", "under_treatment", "resolved"] as const;
type CaseStep = (typeof CASE_STEPS)[number];

/** Moves a case one step forward or back, and/or changes its notes.
 *  Resolving a case also resolves the alert that opened it; moving it back
 *  out of Resolved reopens that alert, unless the rule has raised a newer one. */
export function updateHealthCase(db: DB, id: number, change: { status?: CaseStep; notes?: string }, now = new Date().toISOString()): CaseStep {
  const current = db.prepare("SELECT status, notes, alert_id FROM health_cases WHERE id = ?").get(id) as
    | { status: CaseStep; notes: string; alert_id: number | null }
    | undefined;
  if (!current) throw new MutationError("That health case does not exist.", 404);
  const status = change.status ?? current.status;
  if (Math.abs(CASE_STEPS.indexOf(status) - CASE_STEPS.indexOf(current.status)) > 1) {
    throw new MutationError("A case moves one step at a time.", 409);
  }
  db.transaction(() => {
    db.prepare("UPDATE health_cases SET status = ?, notes = ?, updated_at = ? WHERE id = ?").run(status, change.notes ?? current.notes, now, id);
    if (!current.alert_id || status === current.status) return;
    if (status === "resolved") {
      db.prepare("UPDATE alerts SET status = 'resolved', resolved_at = ? WHERE id = ? AND status <> 'resolved'").run(now, current.alert_id);
    } else if (current.status === "resolved") {
      const alert = db.prepare("SELECT dedupe_key FROM alerts WHERE id = ?").get(current.alert_id) as { dedupe_key: string } | undefined;
      const newer = alert && db.prepare("SELECT 1 FROM alerts WHERE dedupe_key = ? AND status <> 'resolved'").get(alert.dedupe_key);
      if (alert && !newer) db.prepare("UPDATE alerts SET status = 'acknowledged', resolved_at = NULL WHERE id = ?").run(current.alert_id);
    }
  })();
  return status;
}

/** Deletes a case, for one opened by mistake. The alert that opened it, if any, stays. */
export function deleteHealthCase(db: DB, id: number): void {
  const info = db.prepare("DELETE FROM health_cases WHERE id = ?").run(id);
  if (info.changes === 0) throw new MutationError("That health case does not exist.", 404);
}

// --- Store items -----------------------------------------------------------------

export type ItemFields = { name: string; category: Item["category"]; unit: string; minLevel: number };

function checkItemNameFree(db: DB, name: string, exceptId?: number): void {
  const row = db.prepare("SELECT id FROM inventory_items WHERE lower(name) = lower(?)").get(name) as { id: number } | undefined;
  if (row && row.id !== exceptId) throw new MutationError(`There is already an item called ${name}.`, 409);
}

/** Adds a store item. An opening balance is recorded as a stock-in entry, so
 *  the balance is set by the stock trigger like every other entry. */
export function createItem(
  db: DB,
  input: ItemFields & { openingBalance?: number | null; expiryDate?: string | null },
  userId: number | null,
  today: string,
): { id: number } {
  return db.transaction(() => {
    checkItemNameFree(db, input.name);
    const info = db
      .prepare("INSERT INTO inventory_items (name, category, unit, min_level) VALUES (?, ?, ?, ?)")
      .run(input.name, input.category, input.unit, input.minLevel);
    const id = Number(info.lastInsertRowid);
    if (input.openingBalance && input.openingBalance > 0) {
      db.prepare(
        "INSERT INTO stock_transactions (item_id, type, quantity, date, expiry_date, note, entered_by) VALUES (?, 'in', ?, ?, ?, 'Opening balance', ?)",
      ).run(id, input.openingBalance, today, input.expiryDate ?? null, userId);
    }
    runItemRules(db, id, today);
    return { id };
  })();
}

const ITEM_COLUMNS: Record<keyof ItemFields, string> = { name: "name", category: "category", unit: "unit", minLevel: "min_level" };

/** Changes an item's name, category, unit or minimum level, then re-checks it. */
export function updateItem(db: DB, id: number, changes: Partial<ItemFields>, today: string): void {
  db.transaction(() => {
    if (!db.prepare("SELECT 1 FROM inventory_items WHERE id = ?").get(id)) throw new MutationError("That item does not exist.", 404);
    if (changes.name !== undefined) checkItemNameFree(db, changes.name, id);
    const keys = (Object.keys(changes) as (keyof ItemFields)[]).filter((k) => changes[k] !== undefined);
    if (keys.length > 0) {
      const sets = keys.map((k) => `${ITEM_COLUMNS[k]} = @${k}`).join(", ");
      db.prepare(`UPDATE inventory_items SET ${sets} WHERE id = @id`).run({ ...pick(changes, keys), id });
    }
    runItemRules(db, id, today);
  })();
}

// --- Activities ----------------------------------------------------------------

/** Adds a child to an activity (kabaddi, rangoli...). */
export function addActivityMember(db: DB, activityId: number, studentId: number, today: string): void {
  const activity = db.prepare("SELECT name FROM activities WHERE id = ?").get(activityId) as { name: string } | undefined;
  if (!activity) throw new MutationError("That activity does not exist.", 404);
  const student = db.prepare("SELECT name FROM students WHERE id = ?").get(studentId) as { name: string } | undefined;
  if (!student) throw new MutationError("That child does not exist.", 404);
  if (db.prepare("SELECT 1 FROM activity_members WHERE activity_id = ? AND student_id = ?").get(activityId, studentId)) {
    throw new MutationError(`${student.name} is already in ${activity.name}.`, 409);
  }
  db.prepare("INSERT INTO activity_members (activity_id, student_id, joined_on) VALUES (?, ?, ?)").run(activityId, studentId, today);
}

/** Takes a child out of an activity. */
export function removeActivityMember(db: DB, activityId: number, studentId: number): void {
  const info = db.prepare("DELETE FROM activity_members WHERE activity_id = ? AND student_id = ?").run(activityId, studentId);
  if (info.changes === 0) throw new MutationError("That child is not in this activity.", 404);
}

// --- Reminders to the warden -----------------------------------------------------

/** Lists class names in plain English: "Class 4", "Class 4 and Class 7", "Class 2, Class 4 and Class 7". */
function listInWords(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** The manager reminds the warden that some classes are not marked yet for a day. */
export function remindWarden(
  db: DB,
  userId: number,
  date: string,
  classes: string[],
  totalClasses = classes.length + 1,
  now = new Date().toISOString(),
): { id: number; message: string } {
  if (classes.length === 0) throw new MutationError("Every class is already marked.", 409);
  if (db.prepare("SELECT 1 FROM reminders WHERE for_date = ? AND done_at IS NULL").get(date)) {
    throw new MutationError("The warden already has a reminder for today that is not ticked off yet.", 409);
  }
  // Short enough to read at a glance on the warden's phone.
  const which =
    classes.length === totalClasses
      ? "any class"
      : classes.length <= 3
        ? listInWords(classes)
        : `${classes.slice(0, 2).join(", ")} and ${classes.length - 2} more classes`;
  const message = `Attendance not marked yet for ${which} today.`;
  const info = db
    .prepare("INSERT INTO reminders (for_date, message, created_by, created_at) VALUES (?, ?, ?, ?)")
    .run(date, message, userId, now);
  return { id: Number(info.lastInsertRowid), message };
}

/** The warden ticks a reminder off. */
export function markReminderDone(db: DB, id: number, now = new Date().toISOString()): void {
  const info = db.prepare("UPDATE reminders SET done_at = ? WHERE id = ? AND done_at IS NULL").run(now, id);
  if (info.changes === 0) throw new MutationError("That reminder does not exist or is already done.", 404);
}
