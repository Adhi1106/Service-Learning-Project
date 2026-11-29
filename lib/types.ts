export type Role = "manager" | "warden";

export type User = { id: number; username: string; name: string; role: Role };

export type Student = {
  id: number;
  admission_no: string;
  name: string;
  gender: "M" | "F";
  dob: string;
  class_name: string;
  room: string;
  school: string;
  admitted_on: string;
  /** Day-to-day care needs; empty for most children. */
  care_needs: string;
};

export type HealthStatus = "healthy" | "minor" | "frequent" | "ongoing";

export const HEALTH_STATUS_LABEL: Record<HealthStatus, string> = {
  healthy: "Healthy",
  minor: "Minor issues",
  frequent: "Frequent illness",
  ongoing: "Ongoing condition",
};

export type HealthRecord = {
  student_id: number;
  blood_group: string;
  height_cm: number | null;
  weight_kg: number | null;
  last_checkup: string | null;
  status: HealthStatus;
  conditions: string;
  allergies: string;
  medication: string;
  remarks: string;
  /** Next specialist consultation, for children with an ongoing condition. */
  next_consultation: string | null;
  consultation_note: string;
};

export type Activity = {
  id: number;
  name: string;
  kind: "Sport" | "Music" | "Art" | "Skill";
  schedule: string;
  place: string;
  led_by: string;
  /** 1 when the children in it must attend. */
  mandatory: number;
  purpose: string;
};

/** The absence reason only children with care needs can be given. */
export const SPECIAL_CARE = "Special care";

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Not known"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const ITEM_CATEGORIES = ["Food", "Medicine", "Hygiene", "Household", "Stationery"] as const;

export type AbsenceReason = { id: number; name: string; is_medical: number };
export type Illness = { id: number; name: string };

export type AttendanceStatus = "present" | "absent";

export type Item = {
  id: number;
  name: string;
  category: (typeof ITEM_CATEGORIES)[number];
  unit: string;
  min_level: number;
  balance: number;
};

export type AlertRule = "repeated_illness" | "low_attendance" | "low_stock" | "expiring_stock";
export type Severity = "critical" | "warning";
export type AlertStatus = "open" | "acknowledged" | "resolved";

export type Alert = {
  id: number;
  rule: AlertRule;
  severity: Severity;
  student_id: number | null;
  item_id: number | null;
  message: string;
  dedupe_key: string;
  trigger_date: string;
  status: AlertStatus;
  created_at: string;
  resolved_at: string | null;
};

export const CASE_STATUSES = ["open", "scheduled", "under_treatment", "resolved"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  open: "Open",
  scheduled: "Scheduled",
  under_treatment: "Under treatment",
  resolved: "Resolved",
};

export const RULE_LABEL: Record<AlertRule, string> = {
  repeated_illness: "Repeated illness",
  low_attendance: "Low attendance",
  low_stock: "Low stock",
  expiring_stock: "Expiring stock",
};
