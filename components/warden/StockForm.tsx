"use client";

// Record stock coming in or going out. Owner: F2 (warden screens); the manager
// uses the same form from the stock pages.
//
// Built for one thumb on a cheap phone: large controls, the item's balance shown
// as soon as it is chosen, common notes one tap away. On a laptop the form and
// the latest entries sit side by side.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Card, CardHeader, Empty, Field, Notice, buttonClass, cx, inputClass } from "@/components/ui";
import { relativeDay } from "@/lib/dates";
import { amount } from "@/lib/format";

type ItemOption = { id: number; name: string; category: string; unit: string; balance: number };
type Entry = { id: number; item: string; unit: string; type: "in" | "out"; quantity: number; date: string; note: string | null; by?: string | null };

const NOTES = {
  out: ["Issued to kitchen", "Issued to dorms", "Issued from sick room", "Issued for school"],
  in: ["Monthly purchase", "Donation in kind", "Purchase, medical store"],
};

type Props = {
  items: ItemOption[];
  today: string;
  recent: Entry[];
  recentTitle?: string;
  initialType: "in" | "out";
  initialItemId?: number;
};

export function StockForm({ items: initialItems, today, recent, recentTitle = "Your recent entries", initialType, initialItemId }: Props) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [itemId, setItemId] = useState<number | "">(initialItemId ?? "");
  const [type, setType] = useState<"out" | "in">(initialType);
  const [quantity, setQuantity] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const item = items.find((i) => i.id === itemId);
  const categories = [...new Set(items.map((i) => i.category))];
  const entered = Number(quantity);
  const after = item && quantity && entered > 0 ? item.balance + (type === "in" ? entered : -entered) : null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return setMessage({ kind: "error", text: "Choose an item." });
    if (!quantity || !(entered > 0)) return setMessage({ kind: "error", text: "Enter a quantity above zero." });
    if (type === "out" && entered > item.balance)
      return setMessage({ kind: "error", text: `Only ${amount(item.balance, item.unit)} of ${item.name} in the store.` });

    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: item.id,
          type,
          quantity: entered,
          expiryDate: type === "in" && expiryDate ? expiryDate : null,
          note: note.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setItems((all) => all.map((i) => (i.id === item.id ? { ...i, balance: data.balance } : i)));
      setMessage({ kind: "ok", text: `Saved. ${item.name}: ${amount(data.balance, item.unit)} now in the store.` });
      setQuantity("");
      setExpiryDate("");
      setNote("");
      startTransition(() => router.refresh());
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error && err.message ? err.message : "Could not save. Check the connection and try again." });
    }
    setSaving(false);
  }

  const toggle = (selected: boolean) =>
    cx("h-11 rounded-[5px] text-[15px] font-medium transition-colors sm:text-sm", selected ? "bg-surface text-ink shadow-[0_0_0_1px_var(--border)]" : "text-muted");

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-2 gap-0.5 rounded-md bg-raised p-0.5" role="radiogroup" aria-label="Kind of entry">
          <button type="button" role="radio" aria-checked={type === "out"} onClick={() => (setType("out"), setMessage(null))} className={toggle(type === "out")}>
            Used (stock out)
          </button>
          <button type="button" role="radio" aria-checked={type === "in"} onClick={() => (setType("in"), setMessage(null))} className={toggle(type === "in")}>
            Arrived (stock in)
          </button>
        </div>

        <Card className="space-y-4 px-4 py-5 sm:px-5">
          <Field
            label="Item"
            hint={
              item ? (
                <span className="num">
                  In the store now: <span className="font-medium text-ink">{amount(item.balance, item.unit)}</span>
                  {after !== null && after >= 0 && <> · after this: {amount(after, item.unit)}</>}
                </span>
              ) : undefined
            }
          >
            <select
              className={cx(inputClass, "h-12 sm:h-10")}
              value={itemId}
              onChange={(e) => {
                setItemId(e.target.value ? Number(e.target.value) : "");
                setMessage(null);
              }}
            >
              <option value="">Choose an item</option>
              {categories.map((c) => (
                <optgroup key={c} label={c}>
                  {items
                    .filter((i) => i.category === c)
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={`Quantity${item ? ` (${item.unit})` : ""}`}>
              <input
                className={cx(inputClass, "num h-12 sm:h-10")}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={quantity}
                onChange={(e) => (setQuantity(e.target.value), setMessage(null))}
                placeholder="0"
              />
            </Field>
            {type === "in" && (
              <Field label="Expiry date" optional>
                <input className={cx(inputClass, "h-12 sm:h-10")} type="date" min={today} value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
              </Field>
            )}
          </div>

          <Field label="Note" optional>
            <input
              className={cx(inputClass, "h-12 sm:h-10")}
              value={note}
              maxLength={120}
              onChange={(e) => setNote(e.target.value)}
              placeholder={type === "out" ? "Where it went" : "Supplier or donor"}
            />
          </Field>
          <div className="-mt-2 flex flex-wrap gap-1.5">
            {NOTES[type].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setNote(n)}
                aria-pressed={note === n}
                className={cx(
                  "h-9 rounded-full border px-3 text-[13px] font-medium transition-colors",
                  note === n ? "border-ink bg-primary text-on-primary" : "border-control text-muted hover:text-ink",
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </Card>

        {message && <Notice kind={message.kind}>{message.text}</Notice>}

        <button disabled={saving} className={buttonClass("primary", "lg", "w-full sm:w-auto sm:min-w-40")}>
          {saving ? "Saving..." : type === "out" ? "Save stock out" : "Save stock in"}
        </button>
      </form>

      <Card>
        <CardHeader title={recentTitle} />
        {recent.length === 0 ? (
          <Empty>No entries yet.</Empty>
        ) : (
          <ul className="divide-y divide-rule pb-1">
            {recent.map((t) => (
              <li key={t.id} className="flex items-start justify-between gap-3 px-4 py-2.5 text-sm sm:px-5">
                <span className="min-w-0">
                  <span className="block truncate">
                    <span className={cx("num font-medium", t.type === "in" && "text-pos")}>
                      {t.type === "in" ? "+" : "−"}
                      {amount(t.quantity, t.unit)}
                    </span>{" "}
                    {t.item}
                  </span>
                  <span className="block truncate text-[13px] text-muted">
                    {t.note ?? (t.type === "in" ? "Stock in" : "Stock out")}
                    {t.by ? ` · ${t.by}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-xs leading-5 text-muted">{relativeDay(t.date, today)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
