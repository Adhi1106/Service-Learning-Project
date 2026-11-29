import type { Metadata } from "next";
import { Avatar, Card, CardHeader, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { listStudents, sortedClasses } from "@/lib/queries";

export const metadata: Metadata = { title: "Children" };

// Basic details only. The warden does not see attendance history, alerts or
// health cases.
export default async function WardenStudentsPage() {
  await requireRole("warden");
  const classes = sortedClasses();
  const total = listStudents().length;

  return (
    <>
      <PageHeader title="Children" subtitle={`${total} children in ${classes.length} classes`} />
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {classes.map((c) => {
          const students = listStudents(c);
          return (
            <Card key={c}>
              <CardHeader title={c} subtitle={`${students.length} children`} />
              <ul className="divide-y divide-rule pb-1">
                {students.map((s) => (
                  <li key={s.id} className="flex items-start gap-3 px-4 py-2.5 sm:px-5">
                    <Avatar name={s.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{s.name}</p>
                      <p className="truncate text-[13px] text-muted">{s.room}</p>
                      {s.care_needs && (
                        <p className="mt-1.5 rounded-md bg-accent-soft px-2.5 py-1.5 text-[13px] leading-5 text-accent-ink">
                          <span className="font-medium">Special care: </span>
                          {s.care_needs}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </>
  );
}
