"use client";

// Update a child's health record after a check-up or a doctor's visit. Owner: F1.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, CardHeader, Field, Notice, buttonClass, inputClass, textareaClass } from "@/components/ui";
import { numberOrNull, sendJson } from "@/lib/client";
import { BLOOD_GROUPS, HEALTH_STATUS_LABEL, type HealthRecord, type HealthStatus } from "@/lib/types";

export function HealthRecordForm({ studentId, record, today }: { studentId: number; record: HealthRecord | null; today: string }) {
  const router = useRouter();
  const [f, setF] = useState({
    bloodGroup: record?.blood_group ?? "Not known",
    heightCm: record?.height_cm?.toString() ?? "",
    weightKg: record?.weight_kg?.toString() ?? "",
    lastCheckup: record?.last_checkup ?? "",
    status: record?.status ?? ("healthy" as HealthStatus),
    conditions: record?.conditions ?? "",
    allergies: record?.allergies ?? "",
    medication: record?.medication ?? "",
    remarks: record?.remarks ?? "",
    nextConsultation: record?.next_consultation ?? "",
    consultationNote: record?.consultation_note ?? "",
  });
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof f>) => {
    setMessage(null);
    setF((x) => ({ ...x, ...patch }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const heightCm = numberOrNull(f.heightCm);
    const weightKg = numberOrNull(f.weightKg);
    if (Number.isNaN(heightCm) || Number.isNaN(weightKg)) return setMessage({ kind: "error", text: "Height and weight must be numbers." });
    setBusy(true);
    const res = await sendJson(`/api/students/${studentId}/health`, "PUT", {
      ...f,
      heightCm,
      weightKg,
      lastCheckup: f.lastCheckup || null,
      nextConsultation: f.nextConsultation || null,
      consultationNote: f.consultationNote.trim(),
    });
    setBusy(false);
    if (!res.ok) return setMessage({ kind: "error", text: res.error });
    setMessage({ kind: "ok", text: "Health record saved." });
    router.refresh();
  }

  return (
    <form onSubmit={submit}>
      <Card id="health">
        <CardHeader title="Health record" subtitle="From the yearly check-up, updated after each doctor's visit" />
        <div className="grid grid-cols-1 gap-4 px-4 pb-5 sm:grid-cols-2 sm:px-5 xl:grid-cols-3">
          <Field label="Blood group">
            <select className={inputClass} value={f.bloodGroup} onChange={(e) => set({ bloodGroup: e.target.value })}>
              {BLOOD_GROUPS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </Field>
          <Field label="Health group">
            <select className={inputClass} value={f.status} onChange={(e) => set({ status: e.target.value as HealthStatus })}>
              {(Object.keys(HEALTH_STATUS_LABEL) as HealthStatus[]).map((s) => (
                <option key={s} value={s}>
                  {HEALTH_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Last check-up" optional>
            <input className={inputClass} type="date" max={today} value={f.lastCheckup} onChange={(e) => set({ lastCheckup: e.target.value })} />
          </Field>
          <Field label="Height (cm)" optional>
            <input className={inputClass} inputMode="decimal" value={f.heightCm} onChange={(e) => set({ heightCm: e.target.value })} />
          </Field>
          <Field label="Weight (kg)" optional>
            <input className={inputClass} inputMode="decimal" value={f.weightKg} onChange={(e) => set({ weightKg: e.target.value })} />
          </Field>
          <Field label="Allergies" optional>
            <input className={inputClass} value={f.allergies} onChange={(e) => set({ allergies: e.target.value })} maxLength={500} />
          </Field>
          <Field label="Conditions" optional className="sm:col-span-2 xl:col-span-3">
            <textarea className={textareaClass} rows={2} value={f.conditions} onChange={(e) => set({ conditions: e.target.value })} maxLength={500} />
          </Field>
          <Field label="Medication" optional className="sm:col-span-2 xl:col-span-3">
            <textarea className={textareaClass} rows={2} value={f.medication} onChange={(e) => set({ medication: e.target.value })} maxLength={500} />
          </Field>
          <Field label="Next consultation" optional hint="For a child who sees a specialist regularly">
            <input className={inputClass} type="date" value={f.nextConsultation} onChange={(e) => set({ nextConsultation: e.target.value })} />
          </Field>
          <Field label="Consultation: what and where" optional className="sm:col-span-1 xl:col-span-2">
            <input
              className={inputClass}
              value={f.consultationNote}
              onChange={(e) => set({ consultationNote: e.target.value })}
              placeholder="Thyroid review, Indira Gandhi Institute of Child Health"
              maxLength={200}
            />
          </Field>
          <Field label="Doctor's remarks" optional className="sm:col-span-2 xl:col-span-3">
            <textarea className={textareaClass} rows={3} value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} maxLength={500} />
          </Field>
        </div>
        <div className="flex flex-col gap-3 border-t border-rule px-4 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-5">
          {message && (
            <div className="sm:mr-auto">
              <Notice kind={message.kind}>{message.text}</Notice>
            </div>
          )}
          <button disabled={busy} className={buttonClass("primary", "md", "h-11 sm:h-9")}>
            {busy ? "Saving..." : "Save health record"}
          </button>
        </div>
      </Card>
    </form>
  );
}
