"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar, Badge, buttonClass, textareaClass } from "@/components/ui";
import { daysBetween, dayOf, formatDate } from "@/lib/dates";
import type { CaseRow } from "@/lib/queries";
import { CASE_STATUSES, CASE_STATUS_LABEL } from "@/lib/types";

/** One health case on the board: its notes, a button to move it on one step,
 *  and ways to undo: move back a step (or reopen) and delete. */
export function CaseCard({ c, today }: { c: CaseRow; today: string }) {
  const router = useRouter();
  const [notes, setNotes] = useState(c.notes);
  const [saved, setSaved] = useState(c.notes);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "moving">("idle");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const step = CASE_STATUSES.indexOf(c.status);
  const next = CASE_STATUSES[step + 1];
  const prev = step > 0 ? CASE_STATUSES[step - 1] : undefined;
  const resolved = c.status === "resolved";
  const daysOpen = daysBetween(dayOf(c.created_at), resolved ? dayOf(c.updated_at) : today);

  async function send(change: { status?: string; notes?: string }) {
    setError("");
    const res = await fetch(`/api/cases/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(change),
    }).catch(() => null);
    if (!res) throw new Error("Could not reach CareTrack.");
    if (!res.ok) throw new Error((await res.json()).error ?? "Could not update.");
  }

  async function saveNotes() {
    if (notes === saved) return;
    setState("saving");
    try {
      await send({ notes });
      setSaved(notes);
      setState("saved");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  async function move(to: string) {
    // Notes typed but not yet saved go with the move, so nothing is lost.
    setState("moving");
    try {
      await send({ status: to, notes });
      startTransition(() => router.refresh());
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  }

  async function remove() {
    if (!window.confirm(`Delete this ${c.illness.toLowerCase()} case for ${c.student_name}? This cannot be undone.`)) return;
    setState("moving");
    setError("");
    const res = await fetch(`/api/cases/${c.id}`, { method: "DELETE" }).catch(() => null);
    if (!res || !res.ok) {
      setError(res ? ((await res.json()).error ?? "Could not delete.") : "Could not reach CareTrack.");
      setState("idle");
      return;
    }
    startTransition(() => router.refresh());
  }

  const working = state === "moving" || pending;

  return (
    <article className="rounded-md border border-line bg-surface p-3">
      <div className="flex items-start gap-2.5">
        <Avatar name={c.student_name} size="sm" />
        <div className="min-w-0 flex-1">
          <Link href={`/manager/students/${c.student_id}`} className="block truncate text-sm font-medium hover:underline">
            {c.student_name}
          </Link>
          <p className="text-xs text-muted">{c.class_name}</p>
        </div>
        <Badge>{c.illness}</Badge>
      </div>
      <p className="num mt-2.5 text-xs text-muted">
        Opened {formatDate(dayOf(c.created_at))} · {resolved ? `closed after ${daysOpen} days` : daysOpen === 0 ? "today" : `${daysOpen} days open`}
      </p>

      <label className="mt-3 block">
        <span className="mb-1 flex items-center justify-between text-xs font-medium text-muted">
          Notes
          <span aria-live="polite" className="font-normal">
            {state === "saving" ? "Saving..." : state === "saved" && notes === saved ? "Saved" : notes !== saved ? "Not saved yet" : ""}
          </span>
        </span>
        <textarea
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            if (state === "saved") setState("idle");
          }}
          onBlur={saveNotes}
          rows={resolved ? 3 : 4}
          placeholder="Doctor's advice, next visit..."
          className={`${textareaClass} resize-y text-[13px]!`}
        />
      </label>
      {next && (
        <button type="button" disabled={working} onClick={() => move(next)} className={buttonClass("secondary", "sm", "mt-2 w-full")}>
          {working ? "Saving..." : `Move to ${CASE_STATUS_LABEL[next]}`}
        </button>
      )}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        {prev ? (
          <button type="button" disabled={working} onClick={() => move(prev)} className={buttonClass("ghost", "sm", "-ml-2 h-9 sm:h-8")}>
            {resolved ? "Reopen" : `Back to ${CASE_STATUS_LABEL[prev]}`}
          </button>
        ) : (
          <span />
        )}
        <button type="button" disabled={working} onClick={remove} className={buttonClass("ghost", "sm", "-mr-2 h-9 text-neg hover:text-neg sm:h-8")}>
          Delete
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-neg">
          {error}
        </p>
      )}
    </article>
  );
}
