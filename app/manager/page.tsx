import type { Metadata } from "next";
import Link from "next/link";
import { AbsenceChart } from "@/components/manager/AbsenceChart";
import { IconBox, IconPlus } from "@/components/icons";
import {
  Avatar,
  Badge,
  ButtonLink,
  Card,
  CardHeader,
  CaseStatusBadge,
  Dot,
  Empty,
  HeaderLink,
  Meter,
  PageHeader,
  SeverityBadge,
  Stat,
  StatStrip,
  amount,
} from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { daysBetween, formatDate, formatLongDate, relativeDay, todayStr, whenPhrase } from "@/lib/dates";
import { withoutSubject } from "@/lib/format";
import { consultationsDue, getDashboard, healthSummary, listCases, recentActivity } from "@/lib/queries";
import { HEALTH_STATUS_LABEL, type HealthStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Overview" };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default async function DashboardPage() {
  await requireRole("manager");
  const today = todayStr();
  const d = getDashboard(today);
  const activity = recentActivity(4);
  const activeCases = listCases().filter((c) => c.status !== "resolved");
  const totalAlerts = d.openAlerts.critical + d.openAlerts.warning;
  const unmarked = d.classes.total - d.classes.marked;
  const low = d.lowStock.filter((i) => i.is_low).length;
  const expiring = d.lowStock.filter((i) => i.is_expiring).length;

  // The line under the title says what most needs attention today.
  const finding = [
    d.openAlerts.critical > 0 && plural(d.openAlerts.critical, "critical alert"),
    unmarked > 0 && (d.classes.marked === 0 ? "attendance not marked yet" : `${plural(unmarked, "class", "classes")} not marked yet`),
    d.cases.open > 0 && `${plural(d.cases.open, "health case")} to schedule`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={
          <>
            {formatLongDate(today)}
            {finding.length > 0 ? ` · ${finding.join(", ")}` : " · nothing urgent today"}
          </>
        }
      >
        <ButtonLink href="/manager/students/new" variant="secondary">
          <IconPlus size={15} /> Add child
        </ButtonLink>
        {totalAlerts > 0 && (
          <ButtonLink href="/manager/alerts" variant="primary">
            Review {plural(totalAlerts, "alert")}
          </ButtonLink>
        )}
      </PageHeader>

      <StatStrip>
        <Stat
          label="Present today"
          href="/manager/attendance"
          value={d.today.recorded ? d.today.present : "–"}
          unit={d.today.recorded ? `of ${d.today.recorded}` : undefined}
          detail={
            d.today.recorded ? (
              <>
                <Meter value={d.today.present} max={d.today.recorded} className="mb-1.5 mt-1" />
                {d.today.absent} absent · {d.classes.marked} of {d.classes.total} classes marked
              </>
            ) : (
              `${d.students} children · no class marked yet`
            )
          }
        />
        <Stat
          label="Alerts to review"
          href="/manager/alerts"
          value={totalAlerts}
          tone={d.openAlerts.critical ? "negative" : undefined}
          detail={totalAlerts ? `${d.openAlerts.critical} critical · ${d.openAlerts.warning} warning` : "All reviewed"}
        />
        <Stat
          label="Open health cases"
          href="/manager/cases"
          value={d.openCases}
          detail={
            [d.cases.open && `${d.cases.open} new`, d.cases.scheduled && `${d.cases.scheduled} scheduled`, d.cases.under_treatment && `${d.cases.under_treatment} in treatment`]
              .filter(Boolean)
              .join(" · ") || "None open"
          }
        />
        <Stat
          label="Stock to check"
          href="/manager/stock"
          value={d.lowStock.length}
          tone={d.lowStock.length ? "warning" : undefined}
          detail={d.lowStock.length ? `${low} below minimum · ${expiring} expiring` : "Everything above its minimum"}
        />
      </StatStrip>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Needs your attention" subtitle="Open alerts, most serious first" action={<HeaderLink href="/manager/alerts">All alerts</HeaderLink>} />
          {d.recentAlerts.length === 0 ? (
            <Empty>Nothing needs attention right now.</Empty>
          ) : (
            <ul className="pb-2">
              {d.recentAlerts.map((a) => (
                <li key={a.id}>
                  <Link
                    href={a.student_id ? `/manager/students/${a.student_id}` : `/manager/stock/${a.item_id}`}
                    className="flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-raised/60 sm:px-5"
                  >
                    {a.student_name ? <Avatar name={a.student_name} /> : <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-raised text-muted" aria-hidden="true"><IconBox size={16} /></span>}
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium text-ink">{a.student_name ?? a.item_name}</span>
                        <SeverityBadge severity={a.severity} />
                      </p>
                      <p className="mt-0.5 text-[13px] leading-5 text-muted">{withoutSubject(a.message, a.item_name ?? a.student_name)}</p>
                    </div>
                    <span className="shrink-0 text-xs leading-6 text-muted">{relativeDay(a.created_at, today)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Health cases" subtitle="Not yet resolved" action={<HeaderLink href="/manager/cases">Board</HeaderLink>} />
          {activeCases.length === 0 ? (
            <Empty>No open health cases.</Empty>
          ) : (
            <ul>
              {activeCases.slice(0, 4).map((c) => (
                <li key={c.id}>
                  <Link href={`/manager/students/${c.student_id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-raised/60 sm:px-5">
                    <Avatar name={c.student_name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.student_name}</p>
                      <p className="truncate text-[13px] text-muted">
                        {c.illness} · opened {whenPhrase(c.created_at, today)}
                      </p>
                    </div>
                    <CaseStatusBadge status={c.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Consultations today={today} />
          <HealthOverview />
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Absences" subtitle="Children absent on each school day, last 30 days" />
          <div className="px-4 pb-5 sm:px-5">
            <AbsenceChart days={d.chart} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Reasons for absence" subtitle="Last 30 days, most common first" />
          {d.reasons.length === 0 ? (
            <Empty>No absences recorded.</Empty>
          ) : (
            <ul className="space-y-3 px-4 pb-5 sm:px-5">
              {d.reasons.slice(0, 7).map((r, i) => (
                <li key={r.name}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate">{r.name}</span>
                    <span className="num text-muted">{r.count}</span>
                  </div>
                  <Meter value={r.count} max={d.reasons[0].count} tone={i === 0 ? "data" : "muted"} className="mt-1.5 h-1!" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Recent entries" subtitle="Attendance and store entries made by staff" />
          {activity.length === 0 ? (
            <Empty>No entries yet.</Empty>
          ) : (
            <ul className="pb-2">
              {activity.map((a) => (
                <li key={a.key} className="flex items-start justify-between gap-3 px-4 py-2.5 sm:px-5">
                  {a.kind === "attendance" ? (
                    <div className="min-w-0">
                      <p className="text-sm">
                        <span className="font-medium">{a.by ?? "Staff"}</span> marked attendance for <span className="font-medium">{a.className}</span>
                      </p>
                      <p className="num text-[13px] text-muted">
                        {a.total - a.absent} present · {a.absent} absent
                      </p>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <p className="text-sm">
                        <span className="font-medium">{a.entry.by ?? "Staff"}</span> {a.entry.type === "in" ? "received" : "issued"}{" "}
                        <span className="font-medium">
                          {amount(a.entry.quantity, a.entry.unit)} {a.entry.item}
                        </span>
                      </p>
                      <p className="truncate text-[13px] text-muted">{a.entry.note ?? (a.entry.type === "in" ? "Stock in" : "Stock out")}</p>
                    </div>
                  )}
                  <span className="shrink-0 text-xs leading-5 text-muted">{relativeDay(a.date, today)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Stock to check" subtitle="Below minimum or expiring soon" action={<HeaderLink href="/manager/stock">Stock</HeaderLink>} />
          {d.lowStock.length === 0 ? (
            <Empty>Everything is above its minimum level.</Empty>
          ) : (
            <ul className="pb-2">
              {d.lowStock.slice(0, 6).map((i) => (
                <li key={i.id}>
                  <Link href={`/manager/stock/${i.id}`} className="block px-4 py-2.5 transition-colors hover:bg-raised/60 sm:px-5">
                    <p className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm font-medium">{i.name}</span>
                      {i.is_low ? <Badge tone="warning">Low</Badge> : <Badge tone="negative">Expiring</Badge>}
                    </p>
                    <p className="num text-[13px] text-muted">
                      {amount(i.balance, i.unit)} left · minimum {amount(i.min_level, i.unit)}
                      {i.is_expiring && i.expiry_date && ` · expires ${formatDate(i.expiry_date)}`}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

/** Specialist consultations for children with an ongoing condition, overdue first. */
function Consultations({ today }: { today: string }) {
  const due = consultationsDue(today, 60);
  if (due.length === 0) return null;
  return (
    <div className="border-t border-rule pt-3">
      <p className="px-4 pb-1 text-[13px] font-medium sm:px-5">Consultations due</p>
      <ul>
        {due.map((c) => {
          const days = daysBetween(today, c.next_consultation);
          return (
            <li key={c.student_id}>
              <Link href={`/manager/students/${c.student_id}`} className="flex items-start gap-3 px-4 py-2 transition-colors hover:bg-raised/60 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  <p className="line-clamp-2 text-[13px] leading-5 text-muted">{c.consultation_note || "Consultation"}</p>
                </div>
                {days < 0 ? (
                  <Badge tone="negative">{-days === 1 ? "1 day overdue" : `${-days} days overdue`}</Badge>
                ) : days === 0 ? (
                  <Badge tone="warning">Today</Badge>
                ) : days <= 14 ? (
                  <Badge tone="warning">In {days} days</Badge>
                ) : (
                  <span className="num shrink-0 text-xs leading-5 text-muted">{formatDate(c.next_consultation)}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HealthOverview() {
  const summary = healthSummary();
  const dot: Record<HealthStatus, string> = { healthy: "bg-pos", minor: "bg-faint", frequent: "bg-warn", ongoing: "bg-neg" };
  return (
    <div className="mx-4 mb-4 mt-2 rounded-md bg-raised/70 px-3 py-3 sm:mx-5">
      <p className="mb-2 text-[13px] font-medium">Children by health record</p>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
        {(Object.keys(summary) as HealthStatus[]).map((s) => (
          <li key={s} className="flex items-center gap-2">
            <Dot className={dot[s]} />
            <span className="min-w-0 flex-1 truncate text-muted">{HEALTH_STATUS_LABEL[s]}</span>
            <span className="num">{summary[s]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
