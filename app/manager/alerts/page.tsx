import type { Metadata } from "next";
import Link from "next/link";
import { IconBox } from "@/components/icons";
import { AlertActions } from "@/components/manager/AlertActions";
import { AlertStatusBadge, Avatar, Card, Empty, PageHeader, SeverityBadge, cx, segmentClass, segmentTrack } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDate, todayStr, whenPhrase } from "@/lib/dates";
import { withoutSubject } from "@/lib/format";
import { listAlerts } from "@/lib/queries";
import { RULE_LABEL } from "@/lib/types";

export const metadata: Metadata = { title: "Alerts" };

const KINDS = { all: "All", children: "Children", stock: "Stock" } as const;
type Kind = keyof typeof KINDS;

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ show?: string; kind?: string }> }) {
  await requireRole("manager");
  const today = todayStr();
  const params = await searchParams;
  const showResolved = params.show === "resolved";
  const kind: Kind = params.kind === "children" || params.kind === "stock" ? params.kind : "all";

  const all = listAlerts().filter((a) => (kind === "all" ? true : kind === "children" ? a.student_id !== null : a.item_id !== null));
  const active = all.filter((a) => a.status !== "resolved");
  const resolved = all.filter((a) => a.status === "resolved");
  const shown = showResolved ? resolved : active;
  const critical = active.filter((a) => a.severity === "critical").length;

  const href = (next: { show?: boolean; kind?: Kind }) => {
    const q = new URLSearchParams();
    if (next.show ?? showResolved) q.set("show", "resolved");
    const k = next.kind ?? kind;
    if (k !== "all") q.set("kind", k);
    const s = q.toString();
    return `/manager/alerts${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Alerts"
        subtitle={active.length ? `${active.length} to review${critical ? `, ${critical} critical` : ""}. Raised by the three rules after each entry.` : "Raised by the three rules after each attendance or store entry."}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <div className="-mb-px flex gap-5" role="tablist" aria-label="Alert status">
          {[
            { label: "To review", n: active.length, selected: !showResolved, to: href({ show: false }) },
            { label: "Resolved", n: resolved.length, selected: showResolved, to: href({ show: true }) },
          ].map((t) => (
            <Link
              key={t.label}
              href={t.to}
              role="tab"
              aria-selected={t.selected}
              className={cx("border-b-2 pb-2.5 text-sm font-medium transition-colors", t.selected ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}
            >
              {t.label} <span className="num ml-0.5 text-muted">{t.n}</span>
            </Link>
          ))}
        </div>
        <div className={cx(segmentTrack, "mb-2")} aria-label="Show alerts about">
          {(Object.keys(KINDS) as Kind[]).map((k) => (
            <Link key={k} href={href({ kind: k })} className={segmentClass(k === kind)} aria-current={k === kind ? "true" : undefined}>
              {KINDS[k]}
            </Link>
          ))}
        </div>
      </div>

      <Card>
        {shown.length === 0 ? (
          <Empty>{showResolved ? "No resolved alerts here yet." : "You're all caught up. Nothing needs review."}</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {shown.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  {a.student_name ? <Avatar name={a.student_name} /> : <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-raised text-muted" aria-hidden="true"><IconBox size={16} /></span>}
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Link
                        href={a.student_id ? `/manager/students/${a.student_id}` : `/manager/stock/${a.item_id}`}
                        className="font-medium text-ink hover:underline"
                      >
                        {a.student_name ?? a.item_name}
                      </Link>
                      <SeverityBadge severity={a.severity} />
                      {a.status !== "open" && <AlertStatusBadge status={a.status} />}
                    </p>
                    <p className="mt-1 text-sm leading-5">{withoutSubject(a.message, a.item_name ?? a.student_name)}</p>
                    <p className="mt-1 flex flex-wrap gap-x-2 text-[13px] text-muted">
                      <span>{RULE_LABEL[a.rule]}</span>
                      <span aria-hidden="true">·</span>
                      <span>raised {whenPhrase(a.created_at, today)}</span>
                      {a.resolved_at && <span>· resolved {formatDate(a.resolved_at)}</span>}
                      {a.rule === "repeated_illness" && a.status !== "resolved" && (
                        <Link href="/manager/cases" className="font-medium text-accent-ink hover:underline">
                          · View health case
                        </Link>
                      )}
                    </p>
                  </div>
                </div>
                <AlertActions id={a.id} status={a.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
