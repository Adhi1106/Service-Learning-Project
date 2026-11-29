import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ItemForm } from "@/components/manager/ItemForm";
import { Badge, ButtonLink, Card, CardHeader, Empty, PageHeader, Stat, StatStrip, amount, cx } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDate, relativeDay, todayStr } from "@/lib/dates";
import { getItemDetail, type StockTxRow } from "@/lib/queries";

export const metadata: Metadata = { title: "Stock item" };

const RECENT = 15;

function EntryList({ entries, today }: { entries: StockTxRow[]; today: string }) {
  return (
    <ul className="divide-y divide-rule border-t border-rule first:border-t-0">
      {entries.map((t) => (
        <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 py-2.5 text-sm sm:grid-cols-[110px_minmax(0,1fr)_auto] sm:px-5">
          <span className="num hidden text-muted sm:block">{relativeDay(t.date, today)}</span>
          <span className="min-w-0">
            <span className="block truncate">{t.note ?? (t.type === "in" ? "Stock in" : "Stock out")}</span>
            <span className="block truncate text-[13px] text-muted">
              <span className="sm:hidden">{relativeDay(t.date, today)} · </span>
              {t.by ?? "Staff"}
            </span>
          </span>
          <span className={cx("num text-right font-medium", t.type === "in" && "text-pos")}>
            {t.type === "in" ? "+" : "−"}
            {amount(t.quantity, t.unit)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function StockItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("manager");
  const today = todayStr();
  const id = Number((await params).id);
  const item = Number.isInteger(id) ? getItemDetail(id, today) : null;
  if (!item) notFound();

  const since = item.transactions.filter((t) => t.date >= today.slice(0, 8) + "01");
  const usedThisMonth = since.filter((t) => t.type === "out").reduce((s, t) => s + t.quantity, 0);
  const inThisMonth = since.filter((t) => t.type === "in").reduce((s, t) => s + t.quantity, 0);

  return (
    <>
      <PageHeader
        title={item.name}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            {item.category}
            {item.is_low && <Badge tone="warning">Below minimum</Badge>}
            {item.is_expiring && <Badge tone="negative">Expiring soon</Badge>}
          </span>
        }
        back={{ href: "/manager/stock", label: "Stock" }}
      >
        <ButtonLink href={`/manager/stock/entry?item=${item.id}&type=in`} variant="secondary">
          Stock in
        </ButtonLink>
        <ButtonLink href={`/manager/stock/entry?item=${item.id}&type=out`} variant="primary">
          Stock out
        </ButtonLink>
      </PageHeader>

      <StatStrip>
        <Stat label="In the store" value={item.balance} unit={item.unit} tone={item.is_low ? "warning" : undefined} />
        <Stat label="Minimum level" value={item.min_level} unit={item.unit} />
        <Stat label="Used this month" value={usedThisMonth} unit={item.unit} />
        <Stat label="Received this month" value={inThisMonth} unit={item.unit} detail={item.expiry_date ? `Latest expiry ${formatDate(item.expiry_date)}` : undefined} />
      </StatStrip>

      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader title="Entries" subtitle={`Every stock in and out, newest first${item.transactions.length >= 60 ? " (latest 60)" : ""}`} />
          {item.transactions.length === 0 ? (
            <Empty>No entries for this item yet.</Empty>
          ) : (
            <>
              <EntryList entries={item.transactions.slice(0, RECENT)} today={today} />
              {item.transactions.length > RECENT && (
                <details className="group border-t border-rule">
                  <summary className="cursor-pointer list-none px-4 py-3 text-[13px] font-medium text-muted hover:text-ink sm:px-5 [&::-webkit-details-marker]:hidden">
                    <span className="group-open:hidden">Show {item.transactions.length - RECENT} older entries</span>
                    <span className="hidden group-open:inline">Hide older entries</span>
                  </summary>
                  <EntryList entries={item.transactions.slice(RECENT)} today={today} />
                </details>
              )}
            </>
          )}
        </Card>
        <ItemForm item={item} today={today} />
      </div>
    </>
  );
}
