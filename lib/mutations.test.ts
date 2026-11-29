// Tests the writes behind the manager's add and edit forms, on an empty
// in-memory database with only the rows each test needs.

import { beforeEach, describe, expect, it } from "vitest";
import { createEmptyDb, type DB } from "./db";
import {
  MutationError,
  addActivityMember,
  createItem,
  createStudent,
  deleteHealthCase,
  markReminderDone,
  nextAdmissionNo,
  openHealthCase,
  remindWarden,
  removeActivityMember,
  updateItem,
  updateHealthCase,
  updateStudent,
  upsertHealthRecord,
} from "./mutations";

const TODAY = "2026-11-21";
let db: DB;

const child = {
  name: "Ravi K",
  gender: "M" as const,
  dob: "2016-04-02",
  className: "Class 4",
  room: "Boys' Dorm 1",
  school: "Government Higher Primary School (Main), Hosakote",
  admittedOn: "2026-06-10",
};

/** Runs a write and returns the status of the MutationError it throws. */
function refusal(write: () => unknown): number | null {
  try {
    write();
    return null;
  } catch (err) {
    if (err instanceof MutationError) return err.status;
    throw err;
  }
}

beforeEach(() => {
  db = createEmptyDb();
  db.prepare("INSERT INTO users (id, username, name, password_hash, role) VALUES (1, 'sunitha', 'Sunitha Prakash', 'x', 'manager')").run();
  db.prepare("INSERT INTO illnesses (id, name) VALUES (1, 'Fever'), (2, 'Injury')").run();
});

describe("children", () => {
  it("gives a new child the next admission number in the admission year", () => {
    db.prepare(
      "INSERT INTO students (admission_no, name, gender, dob, class_name, room, school, admitted_on) VALUES ('GLT/2021/068', 'A B', 'F', '2015-01-01', 'Class 5', 'Girls'' Dorm', 'S', '2021-06-01')",
    ).run();
    expect(nextAdmissionNo(db, 2026)).toBe("GLT/2026/069");
    expect(createStudent(db, child).admissionNo).toBe("GLT/2026/069");
    expect(createStudent(db, { ...child, name: "Second C" }).admissionNo).toBe("GLT/2026/070");
  });

  it("starts the numbering at 001 when there are no children", () => {
    expect(createStudent(db, child).admissionNo).toBe("GLT/2026/001");
  });

  it("refuses an admission number that is already used", () => {
    createStudent(db, { ...child, admissionNo: "GLT/2026/100" });
    expect(refusal(() => createStudent(db, { ...child, admissionNo: "GLT/2026/100" }))).toBe(409);
    expect(db.prepare("SELECT COUNT(*) AS n FROM students").get()).toEqual({ n: 1 });
  });

  it("creates a blank health record when none is given, and the given one otherwise", () => {
    const a = createStudent(db, child);
    const b = createStudent(db, { ...child, name: "Meena S", gender: "F", health: { bloodGroup: "B+", status: "ongoing", conditions: "Asthma" } });
    const health = (id: number) => db.prepare("SELECT blood_group, status, conditions FROM health_records WHERE student_id = ?").get(id);
    expect(health(a.id)).toEqual({ blood_group: "Not known", status: "healthy", conditions: "" });
    expect(health(b.id)).toEqual({ blood_group: "B+", status: "ongoing", conditions: "Asthma" });
  });

  it("changes only the details given", () => {
    const { id } = createStudent(db, child);
    updateStudent(db, id, { className: "Class 5", room: "Boys' Dorm 2" });
    expect(db.prepare("SELECT name, class_name, room FROM students WHERE id = ?").get(id)).toEqual({
      name: "Ravi K",
      class_name: "Class 5",
      room: "Boys' Dorm 2",
    });
  });

  it("refuses an unknown child, a used admission number, and an admission before birth", () => {
    const a = createStudent(db, child);
    const b = createStudent(db, { ...child, name: "Meena S" });
    expect(refusal(() => updateStudent(db, 999, { name: "X Y" }))).toBe(404);
    expect(refusal(() => updateStudent(db, b.id, { admissionNo: a.admissionNo }))).toBe(409);
    expect(refusal(() => updateStudent(db, b.id, { admittedOn: "2010-01-01" }))).toBe(400);
    // Keeping its own number is fine.
    expect(refusal(() => updateStudent(db, a.id, { admissionNo: a.admissionNo }))).toBeNull();
  });

  it("writes the health record after a check-up, replacing the old one", () => {
    const { id } = createStudent(db, child);
    upsertHealthRecord(db, id, {
      bloodGroup: "O+",
      heightCm: 132.5,
      weightKg: 27,
      lastCheckup: "2026-11-20",
      status: "minor",
      conditions: "",
      allergies: "Peanuts",
      medication: "",
      remarks: "Eyesight to be checked again in March.",
    });
    expect(db.prepare("SELECT blood_group, height_cm, allergies, last_checkup FROM health_records WHERE student_id = ?").get(id)).toEqual({
      blood_group: "O+",
      height_cm: 132.5,
      allergies: "Peanuts",
      last_checkup: "2026-11-20",
    });
    expect(db.prepare("SELECT COUNT(*) AS n FROM health_records").get()).toEqual({ n: 1 });
  });
});

describe("health cases opened by hand", () => {
  it("opens a case with no alert, and refuses a second open case for the same illness", () => {
    const { id: studentId } = createStudent(db, child);
    const { id } = openHealthCase(db, { studentId, illnessId: 2, notes: "Fell in the playground; wrist X-ray at the PHC." });
    expect(db.prepare("SELECT status, alert_id, notes FROM health_cases WHERE id = ?").get(id)).toEqual({
      status: "open",
      alert_id: null,
      notes: "Fell in the playground; wrist X-ray at the PHC.",
    });
    expect(refusal(() => openHealthCase(db, { studentId, illnessId: 2 }))).toBe(409);
    // A different illness is a different case.
    expect(refusal(() => openHealthCase(db, { studentId, illnessId: 1 }))).toBeNull();
    expect(refusal(() => openHealthCase(db, { studentId: 999, illnessId: 1 }))).toBe(404);
    expect(refusal(() => openHealthCase(db, { studentId, illnessId: 999 }))).toBe(404);
  });
});

describe("store items", () => {
  it("records the opening stock as an entry, so the trigger sets the balance", () => {
    const { id } = createItem(db, { name: "Ragi flour", category: "Food", unit: "kg", minLevel: 10, openingBalance: 25, expiryDate: "2027-03-01" }, 1, TODAY);
    expect(db.prepare("SELECT balance FROM inventory_items WHERE id = ?").get(id)).toEqual({ balance: 25 });
    expect(db.prepare("SELECT type, quantity, note, entered_by, expiry_date FROM stock_transactions WHERE item_id = ?").all(id)).toEqual([
      { type: "in", quantity: 25, note: "Opening balance", entered_by: 1, expiry_date: "2027-03-01" },
    ]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM alerts").get()).toEqual({ n: 0 });
  });

  it("raises a low-stock alert at once for a new item with less than its minimum", () => {
    const { id } = createItem(db, { name: "Soap bars", category: "Hygiene", unit: "pcs", minLevel: 20 }, 1, TODAY);
    expect(db.prepare("SELECT rule, item_id FROM alerts").all()).toEqual([{ rule: "low_stock", item_id: id }]);
  });

  it("refuses a second item with the same name, whatever the case", () => {
    createItem(db, { name: "Ragi flour", category: "Food", unit: "kg", minLevel: 10 }, 1, TODAY);
    expect(refusal(() => createItem(db, { name: "ragi FLOUR", category: "Food", unit: "kg", minLevel: 5 }, 1, TODAY))).toBe(409);
  });

  it("re-checks the rules when the minimum level is raised", () => {
    const { id } = createItem(db, { name: "Ragi flour", category: "Food", unit: "kg", minLevel: 10, openingBalance: 25 }, 1, TODAY);
    expect(db.prepare("SELECT COUNT(*) AS n FROM alerts").get()).toEqual({ n: 0 });
    updateItem(db, id, { minLevel: 30 }, TODAY);
    expect(db.prepare("SELECT min_level FROM inventory_items WHERE id = ?").get(id)).toEqual({ min_level: 30 });
    expect(db.prepare("SELECT rule, status FROM alerts WHERE item_id = ?").all(id)).toEqual([{ rule: "low_stock", status: "open" }]);
  });

  it("refuses an unknown item and a name another item has", () => {
    createItem(db, { name: "Ragi flour", category: "Food", unit: "kg", minLevel: 10 }, 1, TODAY);
    const { id } = createItem(db, { name: "Rice", category: "Food", unit: "kg", minLevel: 10 }, 1, TODAY);
    expect(refusal(() => updateItem(db, 999, { minLevel: 1 }, TODAY))).toBe(404);
    expect(refusal(() => updateItem(db, id, { name: "Ragi Flour" }, TODAY))).toBe(409);
  });
});

describe("activity members", () => {
  it("adds a child once, refuses a second time, and removes them", () => {
    const { id } = createStudent(db, child);
    db.prepare("INSERT INTO activities (id, name, kind, schedule) VALUES (1, 'Kabaddi', 'Sport', 'Tue and Thu, 5 pm')").run();

    addActivityMember(db, 1, id, TODAY);
    expect(db.prepare("SELECT joined_on FROM activity_members WHERE activity_id = 1 AND student_id = ?").get(id)).toEqual({ joined_on: TODAY });
    expect(refusal(() => addActivityMember(db, 1, id, TODAY))).toBe(409);
    expect(refusal(() => addActivityMember(db, 99, id, TODAY))).toBe(404);

    removeActivityMember(db, 1, id);
    expect(refusal(() => removeActivityMember(db, 1, id))).toBe(404);
  });

  it("keeps the consultation date on the health record", () => {
    const { id } = createStudent(db, child);
    upsertHealthRecord(db, id, {
      bloodGroup: "O+",
      heightCm: null,
      weightKg: null,
      lastCheckup: null,
      status: "ongoing",
      conditions: "Down syndrome",
      allergies: "",
      medication: "",
      remarks: "",
      nextConsultation: "2026-12-05",
      consultationNote: "Thyroid review",
    });
    expect(db.prepare("SELECT next_consultation, consultation_note FROM health_records WHERE student_id = ?").get(id)).toEqual({
      next_consultation: "2026-12-05",
      consultation_note: "Thyroid review",
    });
  });
});

describe("reminders to the warden", () => {
  it("names the classes, refuses the same reminder twice, and can be ticked off", () => {
    const r = remindWarden(db, 1, TODAY, ["Class 4", "Class 7"]);
    expect(r.message).toBe("Attendance not marked yet for Class 4 and Class 7 today.");
    expect(refusal(() => remindWarden(db, 1, TODAY, ["Class 4", "Class 7"]))).toBe(409);
    expect(refusal(() => remindWarden(db, 1, TODAY, []))).toBe(409);

    markReminderDone(db, r.id);
    expect(refusal(() => markReminderDone(db, r.id))).toBe(404);
    // Once ticked off, another can be sent. Many classes are summed up; all of them reads "any class".
    expect(remindWarden(db, 1, TODAY, ["Class 1", "Class 2", "Class 4", "Class 7"], 10).message).toBe("Attendance not marked yet for Class 1, Class 2 and 2 more classes today.");
    markReminderDone(db, 2);
    expect(remindWarden(db, 1, TODAY, ["Class 1", "Class 2"], 2).message).toBe("Attendance not marked yet for any class today.");
  });
});

describe("health cases: typed reasons, undo and delete", () => {
  it("opens a case with a typed reason and refuses the same open reason twice", () => {
    const { id: studentId } = createStudent(db, child);
    const { id } = openHealthCase(db, { studentId, reason: "Sprained ankle", notes: "Fell during kabaddi." });
    expect(db.prepare("SELECT illness_id, reason, status FROM health_cases WHERE id = ?").get(id)).toEqual({
      illness_id: null,
      reason: "Sprained ankle",
      status: "open",
    });
    expect(refusal(() => openHealthCase(db, { studentId, reason: "sprained ankle" }))).toBe(409);
    expect(refusal(() => openHealthCase(db, { studentId, reason: "  " }))).toBe(400);
  });

  it("moves a case back and forth one step, reopens the alert, and deletes", () => {
    const { id: studentId } = createStudent(db, child);
    const alert = db
      .prepare(
        `INSERT INTO alerts (rule, severity, student_id, message, dedupe_key, trigger_date, created_at)
         VALUES ('repeated_illness', 'critical', ?, 'x', 'illness:x', ?, ?)`,
      )
      .run(studentId, TODAY, TODAY);
    const { id } = openHealthCase(db, { studentId, illnessId: 1 });
    db.prepare("UPDATE health_cases SET status = 'under_treatment', alert_id = ? WHERE id = ?").run(alert.lastInsertRowid, id);

    expect(updateHealthCase(db, id, { status: "resolved" })).toBe("resolved");
    expect(db.prepare("SELECT status FROM alerts WHERE id = ?").get(alert.lastInsertRowid)).toEqual({ status: "resolved" });

    // Undo: back out of Resolved reopens the alert that opened the case.
    expect(updateHealthCase(db, id, { status: "under_treatment" })).toBe("under_treatment");
    expect(db.prepare("SELECT status FROM alerts WHERE id = ?").get(alert.lastInsertRowid)).toEqual({ status: "acknowledged" });
    expect(updateHealthCase(db, id, { status: "scheduled" })).toBe("scheduled");
    expect(refusal(() => updateHealthCase(db, id, { status: "resolved" }))).toBe(409); // two steps at once

    deleteHealthCase(db, id);
    expect(refusal(() => deleteHealthCase(db, id))).toBe(404);
  });
});
