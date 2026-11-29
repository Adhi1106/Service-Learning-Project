import type { Metadata } from "next";
import Link from "next/link";
import { CaseCard } from "@/components/manager/CaseCard";
import { IconPlus } from "@/components/icons";
import { Avatar, Badge, ButtonLink, Card, CardHeader, Dot, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { daysBetween, formatDate, todayStr } from "@/lib/dates";
import { consultationsDue, listCases } from "@/lib/queries";
import { CASE_STATUSES, CASE_STATUS_LABEL } from "@/lib/types";

export const metadata: Metadata = { title: "Health cases" };

const DOT = { open: "bg-neg", scheduled: "bg-warn", under_treatment: "bg-accent", resolved: "bg-pos" } as const;
const RESOLVED_SHOWN = 6;

export default async function CasesPage() {
  await requireRole("manager");
  const today = todayStr();
  const cases = listCases();
  const active = cases.filter((c) => c.status !== "resolved").length;
  // Every planned specialist review, overdue first (the Overview shows the next 60 days).
  const consultations = consultationsDue(today, 3650);
  const overdue = consultations.filter((k) => k.next_consultation < today).length;

  return (
    <>
      <PageHeader
        title="Health cases"
        subtitle={`${active} open. A case opens by itself when a child is absent with the same illness 3 times in 30 days, or you can open one.`}
      >
        <ButtonLink href="/manager/cases/new" variant="primary">
          <IconPlus size={15} /> Open a case
        </ButtonLink>
      </PageHeader>

      {consultations.length > 0 && (
        <Card className="mb-4">
          <CardHeader
            title="Consultations"
            subtitle={
              overdue > 0
                ? `${overdue} overdue. Specialist reviews for children with a disability; update the date on the child's page after each visit.`
                : "Specialist reviews for children with a disability; update the date on the child's page after each visit."
            }
          />
          <ul className="grid grid-cols-1 border-t border-rule md:grid-cols-2 xl:grid-cols-3">
            {consultations.map((k) => {
              const days = daysBetween(today, k.next_consultation);
              return (
                <li key={k.student_id} className="border-b border-rule md:border-r md:last:border-r-0">
                  <div className="flex items-start gap-3 px-4 py-3 sm:px-5">
                    <Avatar name={k.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <Link href={`/manager/students/${k.student_id}`} className="text-sm font-medium hover:underline">
                          {k.name}
                        </Link>
                        {days < 0 ? (
                          <Badge tone="negative">{-days === 1 ? "1 day overdue" : `${-days} days overdue`}</Badge>
                        ) : days <= 14 ? (
                          <Badge tone="warning">{days === 0 ? "Today" : `In ${days} days`}</Badge>
                        ) : null}
                      </p>
                      <p className="num text-[13px] text-muted">
                        {k.class_name} · due {formatDate(k.next_consultation)}
                      </p>
                      <p className="mt-0.5 text-[13px] leading-5 text-muted">{k.consultation_note}</p>
                      <Link href={`/manager/students/${k.student_id}/edit#health`} className="mt-1 inline-block text-[13px] font-medium text-accent-ink hover:underline">
                        {days < 0 ? "Record the visit or set a new date" : "Change date"}
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        {CASE_STATUSES.map((status) => {
          const inColumn = cases.filter((c) => c.status === status);
          const shown = status === "resolved" ? inColumn.slice(0, RESOLVED_SHOWN) : inColumn;
          return (
            <section key={status} aria-labelledby={`col-${status}`} className="rounded-lg bg-raised/70 p-2">
              <h2 id={`col-${status}`} className="flex items-center gap-2 px-2 pb-2 pt-1 text-sm font-medium">
                <Dot className={DOT[status]} />
                {CASE_STATUS_LABEL[status]}
                <span className="num ml-auto text-[13px] font-normal text-muted">{inColumn.length}</span>
              </h2>
              <div className="space-y-2">
                {inColumn.length === 0 && <p className="rounded-md border border-dashed border-control px-3 py-5 text-center text-[13px] text-muted">No cases here</p>}
                {shown.map((c) => (
                  <CaseCard key={`${c.id}-${c.status}-${c.updated_at}`} c={c} today={today} />
                ))}
                {inColumn.length > shown.length && (
                  <p className="px-2 py-1 text-[13px] text-muted">and {inColumn.length - shown.length} earlier, on each child&apos;s page</p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
