import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { IconPencil, IconPlus } from "@/components/icons";
import { Avatar, Badge, ButtonLink, Card, CardHeader, CaseStatusBadge, Empty, HeaderLink, HealthBadge, Notice, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { dayOf, daysBetween, formatDate, todayStr } from "@/lib/dates";
import { getStudentProfile, type CalendarDay } from "@/lib/queries";
import { MIN_ATTENDANCE_PCT } from "@/lib/rules/rules";
import type { HealthRecord } from "@/lib/types";

export const metadata: Metadata = { title: "Child" };

export default async function StudentProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ added?: string }> }) {
  await requireRole("manager");
  const today = todayStr();
  const id = Number((await params).id);
  const profile = Number.isInteger(id) ? getStudentProfile(id, today) : null;
  if (!profile) notFound();
  const justAdded = (await searchParams).added === "1";
  const { student, health, attendance, year, activities, absences, cases, calendar } = profile;
  const yearLabel = today.slice(0, 4);
  const age = Math.floor(daysBetween(student.dob, today) / 365.25);
  const low = attendance.pct !== null && attendance.pct < MIN_ATTENDANCE_PCT;
  const openCases = cases.filter((c) => c.status !== "resolved");

  const facts: [string, string][] = [
    ["Admission no.", student.admission_no],
    ["Age", `${age} years, ${student.gender === "M" ? "boy" : "girl"}`],
    ["Date of birth", formatDate(student.dob)],
    ["Dorm", student.room],
    ["School", student.school],
    ["At the home since", formatDate(student.admitted_on)],
  ];

  return (
    <>
      <PageHeader title={student.name} back={{ href: "/manager/students", label: "Children" }} subtitle={`${student.class_name} · ${student.room}`}>
        <ButtonLink href={`/manager/cases/new?student=${student.id}`} variant="secondary">
          <IconPlus size={15} /> Open health case
        </ButtonLink>
        <ButtonLink href={`/manager/students/${student.id}/edit`} variant="secondary">
          <IconPencil size={14} /> Edit
        </ButtonLink>
      </PageHeader>

      {justAdded && (
        <div className="mb-4">
          <Notice kind="ok">
            {student.name} has been added to {student.class_name}. The warden will see the child on today&apos;s attendance list.
          </Notice>
        </div>
      )}

      {student.care_needs && (
        <div className="mb-4 rounded-lg border border-accent/30 bg-accent-soft px-4 py-3 sm:px-5">
          <p className="text-[13px] font-medium text-accent-ink">Special care</p>
          <p className="mt-0.5 text-sm leading-5 text-accent-ink">{student.care_needs}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center gap-4 px-4 pt-5 sm:px-5">
            <Avatar name={student.name} size="xl" />
            <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {facts.slice(0, 3).map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-[13px] text-muted">{k}</dt>
                  <dd className="truncate text-sm">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 pb-5 pt-4 sm:grid-cols-3 sm:px-5">
            {facts.slice(3).map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-[13px] text-muted">{k}</dt>
                <dd className="text-sm">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <div className="px-4 py-5 sm:px-5">
            <p className="text-[13px] text-muted">Attendance in {yearLabel}</p>
            <p className="num mt-1 text-[30px] font-medium leading-9 tracking-[-0.01em]">{year.pct === null ? "–" : `${year.pct}%`}</p>
            <p className="num text-[13px] text-muted">
              {year.days_present} of {year.days_recorded} school days present
            </p>
            <p className="num mt-3 border-t border-rule pt-3 text-sm">
              Last 30 days: <span className={low ? "font-medium text-warn" : "font-medium"}>{attendance.pct === null ? "–" : `${attendance.pct}%`}</span>
              <span className="text-muted">
                {" "}
                ({attendance.days_present} of {attendance.days_recorded})
              </span>
            </p>
            {low && (
              <p className="mt-3">
                <Badge tone="warning">Below {MIN_ATTENDANCE_PCT}%</Badge>
              </p>
            )}
            {openCases.length > 0 && (
              <p className="mt-3 text-[13px]">
                <Link href="/manager/cases" className="font-medium text-accent-ink hover:underline">
                  {openCases.length} open health {openCases.length === 1 ? "case" : "cases"}
                </Link>
              </p>
            )}
          </div>
        </Card>
      </div>

      <HealthRecordCard health={health} today={today} studentId={student.id} />

      <Card className="mt-4">
        <CardHeader title={`Attendance in ${yearLabel}`} subtitle="Each square is a day, from January to today. Hover or tap for details." />
        <div className="overflow-x-auto px-4 pb-5 sm:px-5">
          <AttendanceCalendar days={calendar} today={today} since={student.admitted_on} />
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Activities" subtitle="Sports, music and skills outside school" action={<HeaderLink href="/manager/activities">All</HeaderLink>} />
          {activities.length === 0 ? (
            <Empty>Not in any activity yet.</Empty>
          ) : (
            <ul className="divide-y divide-rule pb-1">
              {activities.map((a) => (
                <li key={a.id} className="px-4 py-2.5 sm:px-5">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {a.name}
                    {a.mandatory ? <Badge tone="warning">Mandatory</Badge> : null}
                  </p>
                  <p className="text-[13px] text-muted">
                    {a.schedule} · since {formatDate(a.joined_on)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Absences" subtitle={`${absences.length} in ${yearLabel}, newest first`} />
          {absences.length === 0 ? (
            <Empty>No absences this year.</Empty>
          ) : (
            <ul className="divide-y divide-rule pb-1">
              {absences.map((a) => (
                <li key={a.date} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-5">
                  <span className="num text-muted">{formatDate(a.date)}</span>
                  <span className="text-right">{a.illness ? `${a.reason}: ${a.illness}` : a.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Health cases" subtitle="Opened by the rule or by hand" />
          {cases.length === 0 ? (
            <Empty>No health cases recorded.</Empty>
          ) : (
            <ul className="divide-y divide-rule pb-1">
              {cases.map((c) => (
                <li key={c.id} className="px-4 py-3 sm:px-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{c.illness}</span>
                    <CaseStatusBadge status={c.status} />
                  </div>
                  <p className="num mt-0.5 text-[13px] text-muted">
                    Opened {formatDate(dayOf(c.created_at))}
                    {c.status === "resolved" && ` · resolved ${formatDate(dayOf(c.updated_at))}`}
                  </p>
                  {c.notes && <p className="mt-1.5 text-sm leading-5 text-muted">{c.notes}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function HealthRecordCard({ health, today, studentId }: { health: HealthRecord | null; today: string; studentId: number }) {
  const edit = (
    <Link href={`/manager/students/${studentId}/edit#health`} className="rounded-md px-1.5 py-1 text-[13px] font-medium text-muted hover:bg-raised hover:text-ink">
      Update
    </Link>
  );
  if (!health) {
    return (
      <Card className="mt-4">
        <CardHeader title="Health record" action={edit} />
        <Empty>No health record yet.</Empty>
      </Card>
    );
  }
  const bmi = health.height_cm && health.weight_kg ? Math.round((10 * health.weight_kg) / (health.height_cm / 100) ** 2) / 10 : null;
  const rows: [string, string][] = [
    ["Blood group", health.blood_group],
    ["Height", health.height_cm ? `${health.height_cm} cm` : "–"],
    ["Weight", health.weight_kg ? `${health.weight_kg} kg` : "–"],
    ["BMI", bmi ? String(bmi) : "–"],
    ["Last check-up", health.last_checkup ? formatDate(health.last_checkup) : "–"],
    ["Allergies", health.allergies || "None known"],
  ];
  const due = !health.last_checkup || daysBetween(health.last_checkup, today) > 365;
  return (
    <Card className="mt-4">
      <CardHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            Health record <HealthBadge status={health.status} />
            {due && <Badge tone="warning">Check-up due</Badge>}
          </span>
        }
        subtitle="From the yearly check-up, updated after each doctor's visit"
        action={edit}
      />
      <div className="grid grid-cols-1 gap-5 px-4 pb-5 sm:px-5 lg:grid-cols-5">
        <dl className="grid content-start grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:col-span-3">
          {rows.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[13px] text-muted">{k}</dt>
              <dd className="num text-sm">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="space-y-3 text-sm lg:col-span-2 lg:border-l lg:border-rule lg:pl-5">
          <div>
            <p className="text-[13px] text-muted">Conditions</p>
            <p>{health.conditions || "None"}</p>
          </div>
          {health.medication && (
            <div>
              <p className="text-[13px] text-muted">Medication</p>
              <p>{health.medication}</p>
            </div>
          )}
          {health.remarks && (
            <div>
              <p className="text-[13px] text-muted">Doctor&apos;s remarks</p>
              <p className="leading-5">{health.remarks}</p>
            </div>
          )}
          {health.next_consultation && (
            <div className="rounded-md bg-raised/70 px-3 py-2.5">
              <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                Next consultation
                {health.next_consultation < today ? (
                  <Badge tone="negative">Overdue</Badge>
                ) : daysBetween(today, health.next_consultation) <= 14 ? (
                  <Badge tone="warning">In {daysBetween(today, health.next_consultation)} days</Badge>
                ) : null}
              </p>
              <p className="num font-medium">{formatDate(health.next_consultation)}</p>
              {health.consultation_note && <p className="mt-0.5 leading-5 text-muted">{health.consultation_note}</p>}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

const WEEKDAY_LABELS = ["Mon", "", "Wed", "", "Fri", ""];
const APPOINTMENT = "Doctor's appointment";

/** The year so far: weeks as columns, Monday to Saturday as rows. Days before
 *  the child came to the home are left blank. On a phone it scrolls sideways
 *  inside its own card. */
function AttendanceCalendar({ days, today, since }: { days: CalendarDay[]; today: string; since: string }) {
  // Pad the first week back to Monday so every column is Monday to Sunday.
  const lead = (new Date(`${days[0].date}T12:00:00`).getDay() + 6) % 7;
  const padded: (CalendarDay | null)[] = [...Array.from({ length: lead }, () => null), ...days];
  const weeks: (CalendarDay | null)[][] = [];
  for (let i = 0; i < padded.length; i += 7) weeks.push(padded.slice(i, i + 7));

  const cell = (d: CalendarDay | null) => {
    if (!d || d.date > today || d.date < since) return "bg-transparent";
    if (d.status === "present") return "bg-accent";
    if (d.status === "absent") return d.label === APPOINTMENT ? "bg-warn" : "bg-neg";
    return d.date === today ? "bg-surface ring-1 ring-inset ring-control" : "bg-raised";
  };
  const title = (d: CalendarDay) =>
    `${formatDate(d.date)}: ${
      d.date < since ? "Before joining the home" : d.status === "present" ? "Present" : d.status === "absent" ? `Absent (${d.label})` : d.date === today ? "Not marked yet" : "No school"
    }`;
  const monthOf = (week: (CalendarDay | null)[]) => {
    const firstOfMonth = week.find((d) => d && Number(d.date.slice(8)) === 1);
    return firstOfMonth ? formatDate(firstOfMonth.date).split(" ")[1] : "";
  };

  return (
    <div className="min-w-[640px]">
      <div className="flex gap-[3px]">
        <div className="flex flex-col gap-[3px] pr-1.5 pt-5">
          {WEEKDAY_LABELS.map((l, i) => (
            <span key={i} className="h-3.5 text-[11px] leading-[14px] text-muted">
              {l}
            </span>
          ))}
        </div>
        {weeks.map((week, w) => (
          <div key={w} className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <span className="h-4 whitespace-nowrap text-[11px] leading-4 text-muted">{monthOf(week)}</span>
            {week.slice(0, 6).map((d, i) =>
              d ? (
                <span key={d.date} title={title(d)} aria-label={title(d)} className={`h-3.5 rounded-[2px] ${cell(d)}`} />
              ) : (
                <span key={`pad-${i}`} className="h-3.5" aria-hidden="true" />
              ),
            )}
          </div>
        ))}
      </div>
      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
        <Legend className="bg-accent" label="Present" />
        <Legend className="bg-neg" label="Absent, unwell" />
        <Legend className="bg-warn" label="Doctor's appointment" />
        <Legend className="bg-raised" label="No school (holiday or vacation)" />
      </p>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-3 w-3 rounded-[3px] ${className}`} aria-hidden="true" /> {label}
    </span>
  );
}
