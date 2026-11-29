import type { Metadata } from "next";
import { ActivityMembers } from "@/components/manager/ActivityMembers";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { listActivities, listStudents } from "@/lib/queries";

export const metadata: Metadata = { title: "Activities" };

export default async function ActivitiesPage() {
  await requireRole("manager");
  const activities = listActivities();
  const children = listStudents()
    .map(({ id, name, class_name }) => ({ id, name, class_name }))
    .sort((a, b) => a.class_name.localeCompare(b.class_name, "en", { numeric: true }) || a.name.localeCompare(b.name));
  const taking = new Set(activities.flatMap((a) => a.members.map((m) => m.student_id))).size;

  return (
    <>
      <PageHeader
        title="Activities"
        subtitle={`${taking} of ${children.length} children take part in sports, music or a skill outside school hours.`}
      />
      {activities.length === 0 ? (
        <Card>
          <Empty>No activities recorded.</Empty>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activities.map((a) => (
            <Card key={a.id} className={a.mandatory ? "md:col-span-2 xl:col-span-3" : undefined}>
              <div className="px-4 pb-3 pt-4 sm:px-5">
                <h2 className="flex items-center justify-between gap-2 text-[15px] font-semibold leading-6">
                  {a.name}
                  <span className="flex flex-none gap-1.5">
                    {a.mandatory ? <Badge tone="warning">Mandatory</Badge> : null}
                    <Badge>{a.kind}</Badge>
                  </span>
                </h2>
                <p className="text-[13px] leading-5 text-muted">
                  {a.schedule}
                  {a.place && ` · ${a.place}`}
                </p>
                {a.led_by && <p className="text-[13px] leading-5 text-muted">{a.mandatory ? "Coach" : "Led by"} {a.led_by}</p>}
                {a.purpose && <p className="mt-2 rounded-md bg-raised/70 px-2.5 py-1.5 text-[13px] leading-5">{a.purpose}</p>}
                <p className="num mt-2 text-[13px] font-medium">{a.members.length === 1 ? "1 child" : `${a.members.length} children`}</p>
              </div>
              <ActivityMembers activityId={a.id} activityName={a.name} members={a.members} everyone={children} wide={!!a.mandatory} />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
