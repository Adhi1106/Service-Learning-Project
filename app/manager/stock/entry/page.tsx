import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { StockForm } from "@/components/warden/StockForm";
import { requireRole } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { listItems, recentStockEntries } from "@/lib/queries";

export const metadata: Metadata = { title: "Record stock" };

export default async function ManagerStockEntryPage({ searchParams }: { searchParams: Promise<{ type?: string; item?: string }> }) {
  await requireRole("manager");
  const today = todayStr();
  const params = await searchParams;
  const items = listItems(today).map(({ id, name, category, unit, balance }) => ({ id, name, category, unit, balance }));
  const asked = Number(params.item);
  const item = items.find((i) => i.id === asked);
  const recent = recentStockEntries(8).map(({ id, item, unit, type, quantity, date, note, by }) => ({ id, item, unit, type, quantity, date, note, by }));

  return (
    <>
      <PageHeader
        title="Record stock in or out"
        subtitle="A delivery, a donation, or something taken from the store"
        back={item ? { href: `/manager/stock/${item.id}`, label: item.name } : { href: "/manager/stock", label: "Stock" }}
      />
      <StockForm
        items={items}
        today={today}
        recent={recent}
        recentTitle="Latest entries by all staff"
        initialType={params.type === "in" ? "in" : "out"}
        initialItemId={item?.id}
      />
    </>
  );
}
