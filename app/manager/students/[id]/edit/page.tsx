import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HealthRecordForm } from "@/components/manager/HealthRecordForm";
import { StudentForm } from "@/components/manager/StudentForm";
import { PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { getHealthRecord, getStudent, studentFormOptions } from "@/lib/queries";

export const metadata: Metadata = { title: "Edit child" };

export default async function EditStudentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("manager");
  const id = Number((await params).id);
  const student = Number.isInteger(id) ? getStudent(id) : null;
  if (!student) notFound();
  const today = todayStr();

  return (
    <>
      <PageHeader title={`Edit ${student.name}`} subtitle="Details and health record" back={{ href: `/manager/students/${student.id}`, label: student.name }} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <StudentForm options={studentFormOptions(Number(today.slice(0, 4)))} student={student} today={today} />
        <HealthRecordForm studentId={student.id} record={getHealthRecord(student.id)} today={today} />
      </div>
    </>
  );
}
