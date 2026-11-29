"use client";

// The children in one activity, with add and remove. Owner: F1.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar, buttonClass, cx, inputClass } from "@/components/ui";
import { sendJson } from "@/lib/client";
import type { ActivityMember } from "@/lib/queries";

type Child = { id: number; name: string; class_name: string };

export function ActivityMembers({
  activityId,
  activityName,
  members,
  everyone,
  wide = false,
}: {
  activityId: number;
  activityName: string;
  members: ActivityMember[];
  everyone: Child[];
  /** Members in columns, for a card that spans the page. */
  wide?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [adding, setAdding] = useState("");
  const [busy, setBusy] = useState<number | "add" | null>(null);
  const [error, setError] = useState("");
  const inIt = new Set(members.map((m) => m.student_id));
  const others = everyone.filter((c) => !inIt.has(c.id));
  const classes = [...new Set(others.map((c) => c.class_name))];

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!adding) return;
    setBusy("add");
    setError("");
    const res = await sendJson(`/api/activities/${activityId}/members`, "POST", { studentId: Number(adding) });
    setBusy(null);
    if (!res.ok) return setError(res.error);
    setAdding("");
    startTransition(() => router.refresh());
  }

  async function remove(m: ActivityMember) {
    if (!window.confirm(`Take ${m.name} out of ${activityName}?`)) return;
    setBusy(m.student_id);
    setError("");
    try {
      const res = await fetch(`/api/activities/${activityId}/members?student=${m.student_id}`, { method: "DELETE" });
      if (!res.ok) setError((await res.json()).error ?? "Could not remove.");
    } catch {
      setError("Could not reach CareTrack.");
    }
    setBusy(null);
    startTransition(() => router.refresh());
  }

  return (
    <>
      {members.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted sm:px-5">No children in this activity yet.</p>
      ) : (
        <ul className={wide ? "grid border-t border-rule sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" : "divide-y divide-rule"}>
          {members.map((m) => (
            <li key={m.student_id} className={cx("flex items-center gap-3 px-4 py-2 sm:px-5", wide && "border-b border-rule")}>
              <Avatar name={m.name} size="sm" />
              <Link href={`/manager/students/${m.student_id}`} className="min-w-0 flex-1 hover:underline">
                <span className="block truncate text-sm font-medium">{m.name}</span>
                <span className="block text-xs text-muted">{m.class_name}</span>
              </Link>
              <button
                type="button"
                onClick={() => remove(m)}
                disabled={busy !== null || pending}
                className={buttonClass("ghost", "sm", "h-9 sm:h-8")}
                aria-label={`Take ${m.name} out of ${activityName}`}
              >
                {busy === m.student_id ? "Removing..." : "Remove"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex gap-2 border-t border-rule px-4 py-3 sm:px-5">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Add a child to {activityName}</span>
          <select value={adding} onChange={(e) => (setError(""), setAdding(e.target.value))} className={cx(inputClass, "h-10 sm:h-9")}>
            <option value="">Add a child...</option>
            {classes.map((c) => (
              <optgroup key={c} label={c}>
                {others
                  .filter((o) => o.class_name === c)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button disabled={!adding || busy !== null || pending} className={buttonClass("secondary", "md", "h-10 sm:h-9")}>
          {busy === "add" ? "Adding..." : "Add"}
        </button>
      </form>
      {error && (
        <p role="alert" className="px-4 pb-3 text-[13px] text-neg sm:px-5">
          {error}
        </p>
      )}
    </>
  );
}
