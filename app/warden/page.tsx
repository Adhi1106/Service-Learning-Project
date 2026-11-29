import type { Metadata } from "next";
import Link from "next/link";
import { IconArrowIn, IconArrowOut, IconCheck, IconChevronRight } from "@/components/icons";
import { Card, CardHeader, Empty, Meter, amount, cx } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatLongDate, relativeDay, todayStr } from "@/lib/dates";
import { classAttendanceStatus, recentStockEntries, remindersFor, sortedClasses } from "@/lib/queries";
import { ReminderList } from "@/components/warden/ReminderList";

export const metadata: Metadata = { title: "Today" };

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export default async function WardenHome() {
  const user = await requireRole("warden");
  const today = todayStr();
  const status = classAttendanceStatus(today);
  const classes = sortedClasses().map((name) => {
    const s = status[name] ?? { total: 0, marked: 0, absent: 0 };
    return { name, ...s, done: s.total > 0 && s.marked === s.total };
  });
  const done = classes.filter((c) => c.done).length;
  const next = classes.find((c) => !c.done);
  const mine = recentStockEntries(5, user.id);

  return (
    <>
      <header className="mb-5">
        <h1 className="text-[22px] font-semibold leading-8 tracking-[-0.01em] sm:text-2xl">
          {greeting()}, {user.name.split(" ")[0]}
        </h1>
        <p className="mt-0.5 text-sm text-muted">{formatLongDate(today)}</p>
      </header>

      <ReminderList
        reminders={remindersFor(today, true).map((r) => ({
          id: r.id,
          message: r.message,
          by: r.by,
          time: new Date(r.created_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }),
        }))}
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Today's attendance"
            subtitle={done === classes.length ? "All classes are marked. Thank you." : `${done} of ${classes.length} classes marked`}
          />
          <div className="px-4 pb-3 sm:px-5">
            <Meter value={done} max={classes.length} />
          </div>
          {next && (
            <div className="px-4 pb-3 sm:px-5">
              <Link
                href={`/warden/attendance?class=${encodeURIComponent(next.name)}`}
                className="flex h-12 items-center justify-center rounded-md bg-primary text-[15px] font-medium text-on-primary transition-opacity hover:opacity-90"
              >
                Mark {next.name}
              </Link>
            </div>
          )}
          <ul className="divide-y divide-rule border-t border-rule">
            {classes.map((c) => (
              <li key={c.name}>
                <Link href={`/warden/attendance?class=${encodeURIComponent(c.name)}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors active:bg-raised sm:px-5">
                  <span
                    className={cx(
                      "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-medium",
                      c.done ? "bg-pos-bg text-pos-ink" : "bg-raised text-muted",
                    )}
                    aria-hidden="true"
                  >
                    {c.done ? <IconCheck size={16} /> : c.name.replace(/\D/g, "") || "·"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{c.name}</span>
                    <span className="num block text-[13px] text-muted">
                      {c.done ? `${c.total - c.absent} present · ${c.absent} absent` : `${c.total} children · not marked yet`}
                    </span>
                  </span>
                  <IconChevronRight size={16} className="text-faint" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader title="Store" subtitle="Record what goes out and what comes in" />
            <div className="grid grid-cols-2 gap-2 px-4 pb-4 sm:px-5">
              <Link
                href="/warden/stock?type=out"
                className="flex min-h-24 flex-col justify-between rounded-md bg-primary p-3.5 text-on-primary transition-opacity hover:opacity-90"
              >
                <IconArrowOut size={18} />
                <span>
                  <span className="block font-medium">Issue stock</span>
                  <span className="block text-[13px] opacity-75">Kitchen, dorms, sick room</span>
                </span>
              </Link>
              <Link href="/warden/stock?type=in" className="flex min-h-24 flex-col justify-between rounded-md border border-control p-3.5 transition-colors hover:bg-raised">
                <IconArrowIn size={18} />
                <span>
                  <span className="block font-medium">Receive stock</span>
                  <span className="block text-[13px] text-muted">Deliveries, donations</span>
                </span>
              </Link>
            </div>
          </Card>

          <Card>
            <CardHeader title="Your recent store entries" />
            {mine.length === 0 ? (
              <Empty>Nothing recorded yet.</Empty>
            ) : (
              <ul className="divide-y divide-rule pb-1">
                {mine.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-5">
                    <span className="min-w-0 truncate">
                      {t.type === "in" ? "Received" : "Issued"} <span className="num font-medium">{amount(t.quantity, t.unit)}</span> {t.item}
                    </span>
                    <span className="shrink-0 text-xs text-muted">{relativeDay(t.date, today)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
