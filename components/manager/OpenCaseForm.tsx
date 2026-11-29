"use client";

// Open a health case by hand: an injury, a doctor's referral, anything the
// repeated-illness rule would not catch. Owner: F1.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, Field, Notice, buttonClass, inputClass, textareaClass } from "@/components/ui";
import { sendJson } from "@/lib/client";
import type { Illness } from "@/lib/types";

type Child = { id: number; name: string; class_name: string };

const OTHER = "other";

export function OpenCaseForm({ students, illnesses, initialStudentId }: { students: Child[]; illnesses: Illness[]; initialStudentId?: number }) {
  const router = useRouter();
  const [studentId, setStudentId] = useState(initialStudentId ? String(initialStudentId) : "");
  // An illness id, or OTHER when the manager types the reason.
  const [illnessId, setIllnessId] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const classes = [...new Set(students.map((s) => s.class_name))];
  const other = illnessId === OTHER;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId) return setError("Choose the child.");
    if (!illnessId) return setError("Choose the illness, or Something else.");
    if (other && !reason.trim()) return setError("Write what happened, for example \"Sprained ankle\".");
    setBusy(true);
    const res = await sendJson("/api/cases", "POST", {
      studentId: Number(studentId),
      illnessId: other ? null : Number(illnessId),
      reason: other ? reason.trim() : null,
      notes: notes.trim() || null,
    });
    if (!res.ok) {
      setError(res.error);
      setBusy(false);
      return;
    }
    router.push("/manager/cases");
    router.refresh();
  }

  return (
    <form onSubmit={submit}>
      <Card className="space-y-4 px-4 py-5 sm:px-5">
        <Field label="Child">
          <select className={inputClass} value={studentId} onChange={(e) => (setError(""), setStudentId(e.target.value))} required>
            <option value="">Choose a child</option>
            {classes.map((c) => (
              <optgroup key={c} label={c}>
                {students
                  .filter((s) => s.class_name === c)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label="Illness or reason">
          <select className={inputClass} value={illnessId} onChange={(e) => (setError(""), setIllnessId(e.target.value))} required>
            <option value="">Choose one</option>
            {illnesses.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
            <option value={OTHER}>Something else...</option>
          </select>
        </Field>
        {other && (
          <Field label="What is it?" hint="A few words: an injury, an allergic reaction, a referral">
            <input
              className={inputClass}
              value={reason}
              onChange={(e) => (setError(""), setReason(e.target.value))}
              placeholder="Sprained ankle"
              maxLength={80}
              autoFocus
              required
            />
          </Field>
        )}
        <Field label="Notes" optional hint="What happened, and what has been done so far">
          <textarea className={textareaClass} rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </Field>
        {error && <Notice kind="error">{error}</Notice>}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => router.back()} className={buttonClass("secondary", "md", "h-11 sm:h-9")}>
            Cancel
          </button>
          <button disabled={busy} className={buttonClass("primary", "md", "h-11 sm:h-9")}>
            {busy ? "Opening..." : "Open case"}
          </button>
        </div>
      </Card>
    </form>
  );
}
