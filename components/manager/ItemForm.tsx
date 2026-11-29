"use client";

// Add a new item to the store, or change an item's name, unit or minimum
// level. Owner: F1.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, CardHeader, Field, Notice, buttonClass, inputClass } from "@/components/ui";
import { numberOrNull, sendJson } from "@/lib/client";
import { ITEM_CATEGORIES, type Item } from "@/lib/types";

const UNITS = ["kg", "L", "pcs", "pack", "bottle", "box", "tube", "strip", "sachet"];

export function ItemForm({ item, today }: { item?: Pick<Item, "id" | "name" | "category" | "unit" | "min_level">; today: string }) {
  const router = useRouter();
  const editing = !!item;
  const [f, setF] = useState({
    name: item?.name ?? "",
    category: item?.category ?? "",
    unit: item?.unit ?? "",
    minLevel: item ? String(item.min_level) : "",
    openingBalance: "",
    expiryDate: "",
  });
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof f>) => {
    setMessage(null);
    setF((x) => ({ ...x, ...patch }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const minLevel = numberOrNull(f.minLevel);
    const openingBalance = numberOrNull(f.openingBalance);
    if (minLevel === null || Number.isNaN(minLevel)) return setMessage({ kind: "error", text: "Enter the minimum level as a number." });
    if (Number.isNaN(openingBalance)) return setMessage({ kind: "error", text: "Enter the stock in hand as a number." });
    setBusy(true);
    const base = { name: f.name, category: f.category, unit: f.unit, minLevel };
    const res = editing
      ? await sendJson(`/api/items/${item.id}`, "PATCH", base)
      : await sendJson<{ id: number }>("/api/items", "POST", { ...base, openingBalance, expiryDate: f.expiryDate || null });
    setBusy(false);
    if (!res.ok) return setMessage({ kind: "error", text: res.error });
    if (editing) {
      setMessage({ kind: "ok", text: "Saved." });
      router.refresh();
    } else {
      router.push(`/manager/stock/${(res.data as { id: number }).id}`);
      router.refresh();
    }
  }

  return (
    <form onSubmit={submit}>
      <Card>
        <CardHeader title={editing ? "Item details" : "New item"} subtitle={editing ? "Changing the minimum level re-checks the low-stock rule" : undefined} />
        <div className="grid grid-cols-1 gap-4 px-4 pb-5 sm:grid-cols-2 sm:px-5">
          <Field label="Name" className="sm:col-span-2">
            <input className={inputClass} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Toor dal" required maxLength={60} />
          </Field>
          <Field label="Category">
            <select className={inputClass} value={f.category} onChange={(e) => set({ category: e.target.value as Item["category"] })} required>
              <option value="">Choose one</option>
              {ITEM_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Counted in" hint="kg, L, pcs, pack, bottle...">
            <input className={inputClass} list="unit-options" value={f.unit} onChange={(e) => set({ unit: e.target.value })} required maxLength={20} />
            <datalist id="unit-options">
              {UNITS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </Field>
          <Field label="Minimum level" hint="An alert is raised when stock falls below this">
            <input className={inputClass} inputMode="decimal" value={f.minLevel} onChange={(e) => set({ minLevel: e.target.value })} required />
          </Field>
          {!editing && (
            <>
              <Field label="Stock in hand now" optional hint="Recorded as the opening entry">
                <input className={inputClass} inputMode="decimal" value={f.openingBalance} onChange={(e) => set({ openingBalance: e.target.value })} placeholder="0" />
              </Field>
              <Field label="Expiry date" optional>
                <input className={inputClass} type="date" min={today} value={f.expiryDate} onChange={(e) => set({ expiryDate: e.target.value })} />
              </Field>
            </>
          )}
        </div>
        <div className="flex flex-col gap-3 border-t border-rule px-4 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-5">
          {message && (
            <div className="sm:mr-auto">
              <Notice kind={message.kind}>{message.text}</Notice>
            </div>
          )}
          {!editing && (
            <button type="button" onClick={() => router.back()} className={buttonClass("secondary", "md", "h-11 sm:h-9")}>
              Cancel
            </button>
          )}
          <button disabled={busy} className={buttonClass("primary", "md", "h-11 sm:h-9")}>
            {busy ? "Saving..." : editing ? "Save changes" : "Add item"}
          </button>
        </div>
      </Card>
    </form>
  );
}
