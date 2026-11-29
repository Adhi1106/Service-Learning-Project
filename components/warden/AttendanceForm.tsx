"use client";

// The warden's attendance screen. Owner: F2. Only the warden marks
// attendance; the manager sees it on a read-only page and can send a reminder.
//
// Built for speed on a phone: everyone starts as present, so the warden only
// taps the children who are absent, picks a reason, and saves. On a laptop the
// classes sit in a column beside the list.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconCheck } from "@/components/icons";
import { Avatar, Badge, Card, Notice, buttonClass, cx } from "@/components/ui";
import { formatLongDate } from "@/lib/dates";
import { SPECIAL_CARE, type AbsenceReason, type Illness } from "@/lib/types";

type Row = { studentId: number; name: string; room: string; careNeeds: boolean; absent: boolean; reasonId: number | null; illnessId: number | null };
type SavedRow = { student_id: number; name: string; room: string; care_needs: string; status: string | null; reason_id: number | null; illness_id: number | null };
export type ClassStatus = { total: number; marked: number; absent: number };

type Props = {
  classes: string[];
  status: Record<string, ClassStatus>;
  reasons: AbsenceReason[];
  illnesses: Illness[];
  date: string;
  initialClass: string;
  initialRows: SavedRow[];
};

const toRows = (saved: SavedRow[]): Row[] =>
  saved.map((r) => ({
    studentId: r.student_id,
    name: r.name,
    room: r.room,
    careNeeds: r.care_needs !== "",
    absent: r.status === "absent",
    reasonId: r.reason_id,
    illnessId: r.illness_id,
  }));

export function AttendanceForm({ classes, status: initialStatus, reasons, illnesses, date, initialClass, initialRows }: Props) {
  const router = useRouter();
  const [className, setClassName] = useState(initialClass);
  const [rows, setRows] = useState<Row[]>(() => toRows(initialRows));
  const [status, setStatus] = useState(initialStatus);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [showProblems, setShowProblems] = useState(false);
  const alreadySaved = (status[className]?.marked ?? 0) > 0;

  async function selectClass(cls: string) {
    if (cls === className) return;
    if (dirty && !window.confirm(`You have not saved ${className}. Leave it without saving?`)) return;
    setClassName(cls);
    setLoading(true);
    setMessage(null);
    setShowProblems(false);
    setDirty(false);
    try {
      const res = await fetch(`/api/attendance?class=${encodeURIComponent(cls)}&date=${date}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setRows(toRows(data.rows));
    } catch (err) {
      setRows([]);
      setMessage({ kind: "error", text: err instanceof Error && err.message ? err.message : "Could not load the class. Check the connection." });
    }
    setLoading(false);
  }

  function change(studentId: number, patch: Partial<Row>) {
    setMessage(null);
    setDirty(true);
    setRows((all) => all.map((r) => (r.studentId === studentId ? { ...r, ...patch } : r)));
  }

  const isMedical = (reasonId: number | null) => reasons.some((r) => r.id === reasonId && r.is_medical);
  const incomplete = (r: Row) => r.absent && (r.reasonId === null || (isMedical(r.reasonId) && r.illnessId === null));
  const absentCount = rows.filter((r) => r.absent).length;
  const problems = rows.filter(incomplete);

  async function save() {
    if (problems.length > 0) {
      setShowProblems(true);
      setMessage({ kind: "error", text: `Choose a reason for ${problems.map((p) => p.name).join(", ")}.` });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          class: className,
          entries: rows.map((r) => ({
            studentId: r.studentId,
            status: r.absent ? "absent" : "present",
            reasonId: r.absent ? r.reasonId : null,
            illnessId: r.absent && isMedical(r.reasonId) ? r.illnessId : null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setStatus((s) => ({ ...s, [className]: { total: rows.length, marked: rows.length, absent: data.absent } }));
      setDirty(false);
      const next = classes.find((c) => c !== className && (status[c]?.marked ?? 0) === 0);
      setMessage({ kind: "ok", text: `${className} saved: ${data.present} present, ${data.absent} absent.${next ? ` Next: ${next}.` : ""}` });
      router.refresh();
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error && err.message ? err.message : "Could not save. Check the connection and try again." });
    }
    setSaving(false);
  }

  const chip = (selected: boolean) =>
    cx(
      "h-10 rounded-full border px-3.5 text-sm font-medium transition-colors",
      selected ? "border-ink bg-primary text-on-primary" : "border-control bg-surface text-ink hover:bg-raised",
    );
  const done = classes.filter((c) => (status[c]?.marked ?? 0) > 0).length;

  return (
    <>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-8 tracking-[-0.01em] sm:text-2xl">Attendance</h1>
          <p className="mt-0.5 text-sm text-muted">
            {formatLongDate(date)} · {done} of {classes.length} classes marked
          </p>
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-6">
        {/* Classes: a sideways row of chips on a phone, a column on a laptop. */}
        <div
          className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:sticky lg:top-8 lg:mx-0 lg:mb-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0"
          role="tablist"
          aria-label="Class"
        >
          {classes.map((c) => {
            const s = status[c];
            const marked = (s?.marked ?? 0) > 0;
            const selected = c === className;
            return (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => selectClass(c)}
                className={cx(
                  "flex shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors lg:h-auto lg:rounded-md lg:border-0 lg:px-2.5 lg:py-2 lg:text-left",
                  "h-10",
                  selected ? "border-ink bg-primary text-on-primary lg:bg-active lg:text-ink" : "border-control bg-surface text-ink lg:bg-transparent lg:hover:bg-raised",
                )}
              >
                {marked && <IconCheck size={15} className={selected ? "lg:text-pos" : "text-pos"} />}
                <span className="lg:flex-1">{c}</span>
                <span className={cx("num hidden text-xs font-normal lg:inline", selected ? "text-muted" : "text-muted")}>
                  {marked ? `${s.absent} absent` : s ? `${s.total} to mark` : ""}
                </span>
              </button>
            );
          })}
        </div>

        <div className="min-w-0">
          {alreadySaved && !loading && (
            <div className="mb-3">
              <Notice kind="info">{className} is already saved for this day. Change anything and save again to correct it.</Notice>
            </div>
          )}

          <p className="mb-3 text-sm text-muted">Everyone starts as present. Tap a child who is absent.</p>

          {loading ? (
            <ul className="grid grid-cols-1 gap-2 xl:grid-cols-2" aria-busy="true">
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="h-[62px] rounded-lg border border-line bg-surface" />
              ))}
            </ul>
          ) : rows.length === 0 ? (
            <Card className="px-4 py-8 text-center text-sm text-muted">No children in this class.</Card>
          ) : (
            <ul className="grid grid-cols-1 items-start gap-2 xl:grid-cols-2">
              {rows.map((r) => {
                const problem = showProblems && incomplete(r);
                return (
                  <li
                    key={r.studentId}
                    className={cx(
                      "overflow-hidden rounded-lg border bg-surface transition-colors",
                      r.absent ? (problem ? "border-neg" : "border-warn/60") : "border-line",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => change(r.studentId, r.absent ? { absent: false, reasonId: null, illnessId: null } : { absent: true })}
                      aria-pressed={r.absent}
                      className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-raised"
                    >
                      <Avatar name={r.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{r.name}</span>
                        <span className="flex items-center gap-2 text-[13px] text-muted">
                          <span className="truncate">{r.room}</span>
                          {r.careNeeds && <Badge tone="info">Special care</Badge>}
                        </span>
                      </span>
                      <span
                        className={cx(
                          "inline-flex h-8 min-w-20 items-center justify-center rounded-full px-3 text-sm font-medium",
                          r.absent ? "bg-warn-bg text-warn-ink" : "bg-pos-bg text-pos-ink",
                        )}
                      >
                        {r.absent ? "Absent" : "Present"}
                      </span>
                    </button>

                    {r.absent && (
                      <div className="border-t border-rule bg-raised/50 px-3.5 pb-4 pt-3">
                        <p className="mb-2 text-[13px] font-medium">Reason</p>
                        <div className="flex flex-wrap gap-2">
                          {reasons
                            .filter((reason) => reason.name !== SPECIAL_CARE || r.careNeeds)
                            .map((reason) => (
                            <button
                              key={reason.id}
                              type="button"
                              aria-pressed={r.reasonId === reason.id}
                              onClick={() => change(r.studentId, { reasonId: reason.id, illnessId: null })}
                              className={chip(r.reasonId === reason.id)}
                            >
                              {reason.name}
                            </button>
                          ))}
                        </div>
                        {isMedical(r.reasonId) && (
                          <>
                            <p className="mb-2 mt-4 text-[13px] font-medium">Illness</p>
                            <div className="flex flex-wrap gap-2">
                              {illnesses.map((illness) => (
                                <button
                                  key={illness.id}
                                  type="button"
                                  aria-pressed={r.illnessId === illness.id}
                                  onClick={() => change(r.studentId, { illnessId: illness.id })}
                                  className={chip(r.illnessId === illness.id)}
                                >
                                  {illness.name}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                        {problem && <p className="mt-3 text-[13px] text-neg">{r.reasonId === null ? "Choose a reason." : "Choose the illness."}</p>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {/* Save bar: stays in reach at the bottom of the screen, above the tabs on a phone. */}
          <div className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 mt-4 lg:bottom-6">
            <div className="rounded-lg border border-line bg-surface p-3 shadow-float">
              {message && (
                <div className="mb-2.5">
                  <Notice kind={message.kind}>{message.text}</Notice>
                </div>
              )}
              <div className="flex items-center gap-3">
                <p className="num flex-1 text-sm">
                  <span className="font-medium">{rows.length - absentCount}</span> <span className="text-muted">present</span> ·{" "}
                  <span className="font-medium">{absentCount}</span> <span className="text-muted">absent</span>
                </p>
                <button type="button" onClick={save} disabled={saving || loading || rows.length === 0} className={buttonClass("primary", "lg", "min-w-32")}>
                  {saving ? "Saving..." : alreadySaved && !dirty ? "Saved" : `Save ${className.replace("Class ", "class ")}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
