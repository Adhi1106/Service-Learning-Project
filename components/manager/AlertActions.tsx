"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonClass } from "@/components/ui";
import type { AlertStatus } from "@/lib/types";

/** "Mark as seen" and "Resolve" for one alert. */
export function AlertActions({ id, status }: { id: number; status: AlertStatus }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"acknowledged" | "resolved" | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  async function setStatus(next: "acknowledged" | "resolved") {
    setBusy(next);
    setError("");
    try {
      const res = await fetch(`/api/alerts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) setError((await res.json()).error ?? "Could not update.");
    } catch {
      setError("Could not reach CareTrack.");
    }
    startTransition(() => router.refresh());
    setBusy(null);
  }

  if (status === "resolved") return null;
  const working = busy !== null || pending;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 pl-12 sm:pl-0">
      {status === "open" && (
        <button type="button" disabled={working} onClick={() => setStatus("acknowledged")} className={buttonClass("ghost", "sm")}>
          {busy === "acknowledged" ? "Saving..." : "Mark as seen"}
        </button>
      )}
      <button type="button" disabled={working} onClick={() => setStatus("resolved")} className={buttonClass("secondary", "sm")}>
        {busy === "resolved" ? "Resolving..." : "Resolve"}
      </button>
      {error && (
        <span role="alert" className="w-full text-[13px] text-neg">
          {error}
        </span>
      )}
    </div>
  );
}
