import type { Metadata } from "next";
import { IconPlus } from "@/components/icons";
import { StudentsTable } from "@/components/manager/StudentsTable";
import { ButtonLink, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { attendancePercentages, healthStatuses, listClasses, listStudents } from "@/lib/queries";
import { MIN_ATTENDANCE_PCT } from "@/lib/rules/rules";

export const metadata: Metadata = { title: "Children" };

export default async function StudentsPage() {
  await requireRole("manager");
  const pct = attendancePercentages();
  const health = healthStatuses();
  const classes = listClasses();
  const students = listStudents()
    .map((s) => ({ ...s, pct: pct.get(s.id) ?? null, health: health.get(s.id) ?? null }))
    .sort((a, b) => a.class_name.localeCompare(b.class_name, "en", { numeric: true }) || a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader title="Children" subtitle={`${students.length} children living at the home, in ${classes.length} classes`}>
        <ButtonLink href="/manager/students/new" variant="primary">
          <IconPlus size={15} /> Add child
        </ButtonLink>
      </PageHeader>
      <StudentsTable students={students} classes={classes.sort((a, b) => a.localeCompare(b, "en", { numeric: true }))} minPct={MIN_ATTENDANCE_PCT} />
    </>
  );
}
