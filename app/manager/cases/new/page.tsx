import type { Metadata } from "next";
import { OpenCaseForm } from "@/components/manager/OpenCaseForm";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { getLookups, listStudents } from "@/lib/queries";

export const metadata: Metadata = { title: "Open a health case" };

export default async function NewCasePage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  await requireRole("manager");
  const asked = Number((await searchParams).student);
  const students = listStudents()
    .map(({ id, name, class_name }) => ({ id, name, class_name }))
    .sort((a, b) => a.class_name.localeCompare(b.class_name, "en", { numeric: true }) || a.name.localeCompare(b.name));
  const initial = students.find((s) => s.id === asked);

  return (
    <>
      <PageHeader
        title="Open a health case"
        subtitle="For an injury, a referral, or anything the attendance rule would not catch"
        back={initial ? { href: `/manager/students/${initial.id}`, label: initial.name } : { href: "/manager/cases", label: "Health cases" }}
      />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <OpenCaseForm students={students} illnesses={getLookups().illnesses} initialStudentId={initial?.id} />
        <Card>
          <CardHeader title="How a case moves" />
          <ol className="list-inside list-decimal space-y-2 px-4 pb-5 text-sm leading-5 text-muted sm:px-5">
            <li>Open: needs a doctor&apos;s appointment</li>
            <li>Scheduled: the visit is booked</li>
            <li>Under treatment: following the doctor&apos;s advice</li>
            <li>Resolved: the child is well</li>
          </ol>
        </Card>
      </div>
    </>
  );
}
