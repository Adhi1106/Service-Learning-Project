"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonClass } from "@/components/ui";

/** Sends the warden a reminder about today's classes that are not marked yet. */
export function RemindWarden({ sent }: { sent: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  async function remind() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/reminders", { method: "POST" });
      if (!res.ok) setError((await res.json()).error ?? "Could not send the reminder.");
    } catch {
      setError("Could not reach CareTrack.");
    }
    setBusy(false);
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex shrink-0 flex-col items-stretch gap-1 sm:items-end">
      <button type="button" onClick={remind} disabled={sent || busy || pending} className={buttonClass(sent ? "secondary" : "primary", "md", "h-11 sm:h-9")}>
        {busy ? "Sending..." : sent ? "Reminder sent" : "Remind warden"}
      </button>
      {error && (
        <span role="alert" className="text-[13px] text-neg">
          {error}
        </span>
      )}
    </div>
  );
}
