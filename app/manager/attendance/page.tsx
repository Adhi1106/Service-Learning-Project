import type { Metadata } from "next";
import Link from "next/link";
import { DayPicker } from "@/components/manager/DayPicker";
import { RemindWarden } from "@/components/manager/RemindWarden";
import { Avatar, Badge, Card, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatLongDate, isDateStr, todayStr } from "@/lib/dates";
import { attendanceForClass, classAttendanceStatus, getLookups, remindersFor, sortedClasses } from "@/lib/queries";

export const metadata: Metadata = { title: "Attendance" };

// Read-only for the manager: marking attendance is the warden's job. The
// manager sees which classes are marked and who is absent, and can remind
// the warden about classes still to mark today.
export default async function ManagerAttendancePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requireRole("manager");
  const asked = (await searchParams).date;
  const today = todayStr();
  const date = asked && isDateStr(asked) && asked <= today ? asked : today;
  const isToday = date === today;
  const { reasons, illnesses } = getLookups();
  const reason = (id: number | null) => reasons.find((r) => r.id === id)?.name ?? "";
  const illness = (id: number | null) => illnesses.find((i) => i.id === id)?.name ?? null;

  const status = classAttendanceStatus(date);
  const classes = sortedClasses().map((name) => {
    const s = status[name] ?? { total: 0, marked: 0, absent: 0 };
    const rows = attendanceForClass(name, date);
    return { name, ...s, done: s.total > 0 && s.marked === s.total, absent: rows.filter((r) => r.status === "absent") };
  });
  const unmarked = classes.filter((c) => !c.done);
  const marked = classes.filter((c) => c.done);
  const present = marked.reduce((n, c) => n + c.total - c.absent.length, 0);
  const absentCount = marked.reduce((n, c) => n + c.absent.length, 0);
  const reminder = isToday ? remindersFor(date)[0] : undefined;

  return (
    <>
      <PageHeader
        title="Attendance"
        subtitle={`${formatLongDate(date)} · ${marked.length} of ${classes.length} classes marked by the warden`}
      >
        <DayPicker date={date} today={today} />
      </PageHeader>

      {isToday && unmarked.length > 0 && (
        <Card className="mb-4 flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {unmarked.length === classes.length ? "No class is marked yet today." : `${unmarked.length} ${unmarked.length === 1 ? "class is" : "classes are"} not marked yet.`}
            </p>
            <p className="text-[13px] text-muted">
              {reminder
                ? reminder.done_at
                  ? `The warden ticked off your reminder: "${reminder.message}"`
                  : `Reminder sent: "${reminder.message}" Waiting for the warden.`
                : "Marking is the warden's job. Send a reminder to the warden's Today screen."}
            </p>
          </div>
          <RemindWarden sent={!!reminder && !reminder.done_at} />
        </Card>
      )}

      {marked.length > 0 && (
        <p className="num mb-3 text-sm text-muted">
          So far: <span className="font-medium text-ink">{present}</span> present, <span className="font-medium text-ink">{absentCount}</span> absent
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[...unmarked, ...marked].map((c) => (
          <Card key={c.name}>
            <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
              <div>
                <h2 className="text-[15px] font-semibold leading-6">{c.name}</h2>
                <p className="num text-[13px] text-muted">
                  {c.done ? `${c.total - c.absent.length} present · ${c.absent.length} absent` : `${c.total} children`}
                </p>
              </div>
              {c.done ? <Badge tone="positive">Marked</Badge> : <Badge tone="warning">Not marked</Badge>}
            </div>
            {c.done &&
              (c.absent.length === 0 ? (
                <p className="border-t border-rule px-4 py-3 text-[13px] text-muted sm:px-5">Everyone present.</p>
              ) : (
                <ul className="divide-y divide-rule border-t border-rule">
                  {c.absent.map((r) => (
                    <li key={r.student_id}>
                      <Link href={`/manager/students/${r.student_id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-raised/60 sm:px-5">
                        <Avatar name={r.name} size="sm" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
                        <span className="shrink-0 text-[13px] text-muted">{illness(r.illness_id) ?? reason(r.reason_id)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ))}
          </Card>
        ))}
      </div>
      {classes.length === 0 && (
        <Card>
          <Empty>No children yet.</Empty>
        </Card>
      )}
    </>
  );
}
