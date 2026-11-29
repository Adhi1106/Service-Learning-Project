// Zod schemas for the create and edit forms, shared by the API routes.
// Owner: B1 (Backend: Login, Permissions & APIs).
//
// Date limits that depend on today ("not in the future") are checked in the
// routes after parsing, with `dateProblems` below.

import { z } from "zod";
import { isDateStr } from "./dates";
import { BLOOD_GROUPS } from "./mutations";
import { ITEM_CATEGORIES } from "./types";

const date = (label: string) => z.string().refine(isDateStr, `The ${label} is not a valid date.`);
const text = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min === 1 ? `Enter the ${label}.` : `The ${label} needs at least ${min} characters.`)
    .max(max, `Keep the ${label} under ${max + 1} characters.`);
const note = (label: string, max: number) => z.string().trim().max(max, `Keep the ${label} under ${max + 1} characters.`);

export const HEALTH_STATUS = z.enum(["healthy", "minor", "frequent", "ongoing"]);
export const BLOOD_GROUP = z.enum(BLOOD_GROUPS, "Choose a blood group.");

export const StudentFieldsSchema = z.object({
  name: text("name", 2, 80),
  gender: z.enum(["M", "F"], "Choose boy or girl."),
  dob: date("date of birth"),
  className: text("class", 1, 40),
  room: text("dorm", 1, 60),
  school: text("school", 1, 120),
  admittedOn: date("admission date"),
  admissionNo: z.string().trim().max(30, "Keep the admission number under 31 characters."),
  careNeeds: note("special care needs", 300).optional(),
});

export const NewStudentSchema = StudentFieldsSchema.extend({
  admissionNo: StudentFieldsSchema.shape.admissionNo.nullable().optional(),
  health: z
    .object({
      bloodGroup: BLOOD_GROUP,
      status: HEALTH_STATUS,
      conditions: note("conditions", 200).optional(),
      allergies: note("allergies", 200).optional(),
      medication: note("medication", 200).optional(),
    })
    .nullable()
    .optional(),
});

export const StudentChangesSchema = StudentFieldsSchema.partial()
  .refine((b) => Object.values(b).some((v) => v !== undefined), "Nothing to change.")
  .refine((b) => b.admissionNo === undefined || b.admissionNo.length > 0, "Enter the admission number.");

export const HealthRecordSchema = z.object({
  bloodGroup: BLOOD_GROUP,
  heightCm: z.number().min(30, "Height looks too small (cm).").max(220, "Height looks too large (cm).").nullable(),
  weightKg: z.number().min(5, "Weight looks too small (kg).").max(150, "Weight looks too large (kg).").nullable(),
  lastCheckup: date("check-up date").nullable(),
  status: HEALTH_STATUS,
  conditions: note("conditions", 500),
  allergies: note("allergies", 500),
  medication: note("medication", 500),
  remarks: note("remarks", 500),
  nextConsultation: date("consultation date").nullable().optional(),
  consultationNote: note("consultation note", 200).optional(),
});

export const ActivityMemberSchema = z.object({ studentId: z.number().int().positive("Choose a child.") });

export const NewCaseSchema = z
  .object({
    studentId: z.number().int().positive(),
    illnessId: z.number().int().positive().nullable().optional(),
    reason: note("reason", 80).nullable().optional(),
    notes: note("notes", 2000).nullable().optional(),
  })
  .refine((b) => !!b.illnessId || !!b.reason, "Choose the illness, or write what happened.");

const ItemFieldsSchema = z.object({
  name: text("item name", 2, 60),
  category: z.enum(ITEM_CATEGORIES, "Choose a category."),
  unit: text("unit", 1, 20),
  minLevel: z.number().min(0, "The minimum level cannot be negative.").max(100000),
});

export const NewItemSchema = ItemFieldsSchema.extend({
  openingBalance: z.number().min(0, "The opening stock cannot be negative.").max(100000).nullable().optional(),
  expiryDate: date("expiry date").nullable().optional(),
});

export const ItemChangesSchema = ItemFieldsSchema.partial().refine(
  (b) => Object.values(b).some((v) => v !== undefined),
  "Nothing to change.",
);

/** The first date problem in a child's details, or null. */
export function dateProblems(fields: { dob?: string; admittedOn?: string }, today: string): string | null {
  if (fields.dob && fields.dob >= today) return "The date of birth must be in the past.";
  if (fields.admittedOn && fields.admittedOn > today) return "The admission date cannot be in the future.";
  if (fields.dob && fields.admittedOn && fields.admittedOn < fields.dob) return "The admission date cannot be before the date of birth.";
  return null;
}
