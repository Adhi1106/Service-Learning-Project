"use client";

// Reminders from the manager on the warden's Today screen. Owner: F2.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonClass } from "@/components/ui";

type Reminder = { id: number; message: string; by: string; time: string };

export function ReminderList({ reminders }: { reminders: Reminder[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  async function done(id: number) {
    setBusy(id);
    await fetch(`/api/reminders/${id}`, { method: "PATCH" }).catch(() => null);
    setBusy(null);
    startTransition(() => router.refresh());
  }

  if (reminders.length === 0) return null;
  return (
    <ul className="mb-4 space-y-2" aria-label="Reminders from the manager">
      {reminders.map((r) => (
        <li key={r.id} className="flex flex-col gap-3 rounded-lg border border-warn/50 bg-warn-bg px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-warn-ink">{r.message}</p>
            <p className="text-[13px] text-warn-ink/80">
              Reminder from {r.by} at {r.time}
            </p>
          </div>
          <button type="button" onClick={() => done(r.id)} disabled={busy !== null || pending} className={buttonClass("secondary", "md", "h-11 sm:h-9")}>
            {busy === r.id ? "Saving..." : "Done"}
          </button>
        </li>
      ))}
    </ul>
  );
}
