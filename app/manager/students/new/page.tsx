import type { Metadata } from "next";
import { StudentForm } from "@/components/manager/StudentForm";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { studentFormOptions } from "@/lib/queries";

export const metadata: Metadata = { title: "Add a child" };

export default async function NewStudentPage() {
  await requireRole("manager");
  const today = todayStr();
  const options = studentFormOptions(Number(today.slice(0, 4)));

  return (
    <>
      <PageHeader title="Add a child" subtitle="A new admission to the home" back={{ href: "/manager/students", label: "Children" }} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <StudentForm options={options} today={today} />
        <Card className="lg:sticky lg:top-8">
          <CardHeader title="What happens next" />
          <ul className="space-y-3 px-4 pb-5 text-sm leading-5 text-muted sm:px-5">
            <li>The child appears in their class on the warden&apos;s attendance screen straight away.</li>
            <li>Attendance and the rules start from the first day they are marked.</li>
            <li>Add height, weight and the doctor&apos;s remarks on the child&apos;s page after the first check-up.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
