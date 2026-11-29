import type { Metadata } from "next";
import Link from "next/link";
import { IconChevronRight, IconPlus } from "@/components/icons";
import { Badge, ButtonLink, Card, Empty, Meter, PageHeader, amount, cx, segmentClass, segmentTrack } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDate, relativeDay, todayStr } from "@/lib/dates";
import { listItems } from "@/lib/queries";
import { ITEM_CATEGORIES } from "@/lib/types";

export const metadata: Metadata = { title: "Stock" };

const FILTERS = ["All", "Needs attention", ...ITEM_CATEGORIES] as const;

export default async function StockPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  await requireRole("manager");
  const today = todayStr();
  const asked = (await searchParams).category;
  const filter = FILTERS.find((c) => c === asked) ?? "All";
  const all = listItems(today);
  const attention = all.filter((i) => i.is_low || i.is_expiring);
  const items = filter === "All" ? all : filter === "Needs attention" ? attention : all.filter((i) => i.category === filter);

  return (
    <>
      <PageHeader title="Stock" subtitle={`${all.length} items in the store · ${attention.length} need attention. Balances update with every entry.`}>
        <ButtonLink href="/manager/stock/new" variant="secondary">
          <IconPlus size={15} /> New item
        </ButtonLink>
        <ButtonLink href="/manager/stock/entry" variant="primary">
          Record stock in or out
        </ButtonLink>
      </PageHeader>

      <nav className={cx(segmentTrack, "mb-4")} aria-label="Filter items">
        {FILTERS.map((c) => (
          <Link
            key={c}
            href={c === "All" ? "/manager/stock" : `/manager/stock?category=${encodeURIComponent(c)}`}
            className={segmentClass(c === filter)}
            aria-current={c === filter ? "true" : undefined}
          >
            {c}
            {c === "Needs attention" && <span className="num text-muted">{attention.length}</span>}
          </Link>
        ))}
      </nav>

      <Card>
        {items.length === 0 ? (
          <Empty>Nothing in this list.</Empty>
        ) : (
          <>
            <ul className="divide-y divide-rule md:hidden">
              {items.map((i) => (
                <li key={i.id}>
                  <Link href={`/manager/stock/${i.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-raised">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{i.name}</span>
                        <span className="num shrink-0 text-sm">{amount(i.balance, i.unit)}</span>
                      </p>
                      <p className="mt-0.5 flex items-center justify-between gap-2 text-[13px] text-muted">
                        <span className="num truncate">
                          {i.category} · min {amount(i.min_level, i.unit)}
                        </span>
                        <StatusBadges low={i.is_low} expiring={i.is_expiring} />
                      </p>
                    </div>
                    <IconChevronRight size={16} className="shrink-0 text-faint" />
                  </Link>
                </li>
              ))}
            </ul>

            <table className="hidden w-full text-left text-sm md:table">
              <thead className="text-[13px] text-muted">
                <tr className="border-b border-line">
                  <th className="py-2.5 pl-5 pr-3 font-normal">Item</th>
                  <th className="px-3 py-2.5 text-right font-normal">In store</th>
                  <th className="hidden px-3 py-2.5 font-normal lg:table-cell">Level against minimum</th>
                  <th className="px-3 py-2.5 text-right font-normal">Minimum</th>
                  <th className="hidden px-3 py-2.5 text-right font-normal xl:table-cell">Last received</th>
                  <th className="px-3 py-2.5 text-right font-normal">Expiry</th>
                  <th className="py-2.5 pl-3 pr-5 font-normal">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {items.map((i) => {
                  const scale = Math.max(i.min_level * 3, i.balance, 1);
                  return (
                    <tr key={i.id} className="relative transition-colors hover:bg-raised/60">
                      <td className="py-2.5 pl-5 pr-3">
                        <Link href={`/manager/stock/${i.id}`} className="font-medium after:absolute after:inset-0">
                          {i.name}
                        </Link>
                        <span className="block text-xs text-muted">{i.category}</span>
                      </td>
                      <td className="num whitespace-nowrap px-3 py-2.5 text-right font-medium">{amount(i.balance, i.unit)}</td>
                      <td className="hidden px-3 py-2.5 lg:table-cell">
                        <div className="relative w-36">
                          <Meter value={i.balance} max={scale} tone={i.is_low ? "warning" : "muted"} />
                          <span className="absolute -top-1 h-3.5 w-px bg-ink/50" style={{ left: `${(i.min_level / scale) * 100}%` }} title="Minimum level" />
                        </div>
                      </td>
                      <td className="num whitespace-nowrap px-3 py-2.5 text-right text-muted">{amount(i.min_level, i.unit)}</td>
                      <td className="hidden whitespace-nowrap px-3 py-2.5 text-right text-muted xl:table-cell">{i.last_in ? relativeDay(i.last_in, today) : "–"}</td>
                      <td className={cx("num whitespace-nowrap px-3 py-2.5 text-right", i.is_expiring ? "font-medium text-neg" : "text-muted")}>
                        {i.expiry_date ? formatDate(i.expiry_date) : "–"}
                      </td>
                      <td className="py-2.5 pl-3 pr-5">
                        <StatusBadges low={i.is_low} expiring={i.is_expiring} showFine />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
      </Card>
    </>
  );
}

function StatusBadges({ low, expiring, showFine = false }: { low: boolean; expiring: boolean; showFine?: boolean }) {
  return (
    <span className="flex flex-none gap-1.5">
      {low && <Badge tone="warning">Low</Badge>}
      {expiring && <Badge tone="negative">Expiring</Badge>}
      {!low && !expiring && showFine && <Badge>In stock</Badge>}
    </span>
  );
}
