import type { Metadata } from "next";
import { AttendanceForm } from "@/components/warden/AttendanceForm";
import { requireRole } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { attendanceForClass, classAttendanceStatus, getLookups, sortedClasses } from "@/lib/queries";

export const metadata: Metadata = { title: "Attendance" };

// Only the warden marks attendance, for today. The manager views it and can send a reminder.
export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  await requireRole("warden");
  const { reasons, illnesses } = getLookups();
  const classes = sortedClasses();
  const today = todayStr();
  const status = classAttendanceStatus(today);
  const asked = (await searchParams).class;
  // Open the class that was asked for, or the first one still to mark.
  const initialClass = asked && classes.includes(asked) ? asked : (classes.find((c) => (status[c]?.marked ?? 0) === 0) ?? classes[0]);

  return (
    <AttendanceForm
      classes={classes}
      status={status}
      reasons={reasons}
      illnesses={illnesses}
      date={today}
      initialClass={initialClass}
      initialRows={attendanceForClass(initialClass, today)}
    />
  );
}
