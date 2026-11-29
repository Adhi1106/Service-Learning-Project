import type { Metadata } from "next";
import { ItemForm } from "@/components/manager/ItemForm";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { todayStr } from "@/lib/dates";

export const metadata: Metadata = { title: "New stock item" };

export default async function NewItemPage() {
  await requireRole("manager");
  return (
    <>
      <PageHeader title="New stock item" subtitle="Something the store will keep from now on" back={{ href: "/manager/stock", label: "Stock" }} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <ItemForm today={todayStr()} />
        <Card>
          <CardHeader title="Choosing the minimum level" />
          <p className="px-4 pb-5 text-sm leading-5 text-muted sm:px-5">
            Set it to what the home uses in about a week. When the stock falls below it, you get a low-stock alert in time to buy more. The warden can record
            stock in and out for the new item straight away.
          </p>
        </Card>
      </div>
    </>
  );
}
