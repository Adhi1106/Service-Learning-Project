"use client";

// Add a child, or change a child's details. Owner: F1.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, CardHeader, Field, Notice, buttonClass, cx, inputClass, segmentClass, segmentTrack, textareaClass } from "@/components/ui";
import { sendJson } from "@/lib/client";
import { BLOOD_GROUPS, HEALTH_STATUS_LABEL, type HealthStatus, type Student } from "@/lib/types";

type Options = { classes: string[]; dorms: string[]; schools: string[]; nextAdmissionNo: string };

export function StudentForm({ options, student, today }: { options: Options; student?: Student; today: string }) {
  const router = useRouter();
  const editing = !!student;
  const [f, setF] = useState({
    name: student?.name ?? "",
    gender: student?.gender ?? ("" as "" | "M" | "F"),
    dob: student?.dob ?? "",
    className: student?.class_name ?? "",
    room: student?.room ?? "",
    school: student?.school ?? (options.schools.length === 1 ? options.schools[0] : ""),
    admittedOn: student?.admitted_on ?? today,
    admissionNo: student?.admission_no ?? "",
    careNeeds: student?.care_needs ?? "",
  });
  const [health, setHealth] = useState({ bloodGroup: "Not known", status: "healthy" as HealthStatus, conditions: "", allergies: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof f>) => {
    setError("");
    setF((x) => ({ ...x, ...patch }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.gender) return setError("Choose boy or girl.");
    setBusy(true);
    const body = editing
      ? f
      : { ...f, admissionNo: f.admissionNo.trim() || null, health: { ...health, conditions: health.conditions.trim(), allergies: health.allergies.trim() } };
    const res = await sendJson<{ id: number }>(editing ? `/api/students/${student.id}` : "/api/students", editing ? "PATCH" : "POST", body);
    if (!res.ok) {
      setError(res.error);
      setBusy(false);
      return;
    }
    const id = editing ? student.id : res.data.id;
    router.push(`/manager/students/${id}${editing ? "" : "?added=1"}`);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Card>
        <CardHeader title="Details" subtitle={editing ? `Admission number ${student.admission_no}` : "As written in the admission register"} />
        <div className="grid grid-cols-1 gap-4 px-4 pb-5 sm:grid-cols-2 sm:px-5">
          <Field label="Full name" className="sm:col-span-2" hint="Name and initial, as in the school register">
            <input className={inputClass} value={f.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" required maxLength={80} />
          </Field>
          <Field label="Boy or girl">
            <div className={cx(segmentTrack, "w-full")} role="radiogroup" aria-label="Boy or girl">
              {(["M", "F"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={f.gender === g}
                  onClick={() => set({ gender: g })}
                  className={cx(segmentClass(f.gender === g), "h-9 flex-1")}
                >
                  {g === "M" ? "Boy" : "Girl"}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Date of birth">
            <input className={inputClass} type="date" max={today} value={f.dob} onChange={(e) => set({ dob: e.target.value })} required />
          </Field>
          <Field label="Class">
            <input className={inputClass} list="class-options" value={f.className} onChange={(e) => set({ className: e.target.value })} placeholder="Class 4" required />
            <datalist id="class-options">
              {options.classes.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Dorm">
            <input className={inputClass} list="dorm-options" value={f.room} onChange={(e) => set({ room: e.target.value })} required />
            <datalist id="dorm-options">
              {options.dorms.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="School" className="sm:col-span-2">
            <input className={inputClass} list="school-options" value={f.school} onChange={(e) => set({ school: e.target.value })} required />
            <datalist id="school-options">
              {options.schools.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Came to the home on">
            <input className={inputClass} type="date" max={today} value={f.admittedOn} onChange={(e) => set({ admittedOn: e.target.value })} required />
          </Field>
          <Field label="Admission number" optional={!editing} hint={editing ? undefined : `Leave empty to use ${options.nextAdmissionNo}`}>
            <input
              className={inputClass}
              value={f.admissionNo}
              onChange={(e) => set({ admissionNo: e.target.value })}
              placeholder={editing ? undefined : options.nextAdmissionNo}
              required={editing}
            />
          </Field>
          <Field
            label="Special care needs"
            optional
            className="sm:col-span-2"
            hint="For a child with a disability: what the warden must do each day. Children with care needs can be marked absent for special care."
          >
            <textarea className={textareaClass} rows={2} value={f.careNeeds} onChange={(e) => set({ careNeeds: e.target.value })} maxLength={300} />
          </Field>
        </div>
      </Card>

      {!editing && (
        <Card>
          <CardHeader title="Health" subtitle="What is known today. Update it after the first check-up." />
          <div className="grid grid-cols-1 gap-4 px-4 pb-5 sm:grid-cols-2 sm:px-5">
            <Field label="Blood group">
              <select className={inputClass} value={health.bloodGroup} onChange={(e) => setHealth((h) => ({ ...h, bloodGroup: e.target.value }))}>
                {BLOOD_GROUPS.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </Field>
            <Field label="Health group">
              <select className={inputClass} value={health.status} onChange={(e) => setHealth((h) => ({ ...h, status: e.target.value as HealthStatus }))}>
                {(Object.keys(HEALTH_STATUS_LABEL) as HealthStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {HEALTH_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Known conditions" optional>
              <textarea className={textareaClass} rows={2} value={health.conditions} onChange={(e) => setHealth((h) => ({ ...h, conditions: e.target.value }))} maxLength={200} />
            </Field>
            <Field label="Allergies" optional>
              <textarea className={textareaClass} rows={2} value={health.allergies} onChange={(e) => setHealth((h) => ({ ...h, allergies: e.target.value }))} maxLength={200} />
            </Field>
          </div>
        </Card>
      )}

      {error && <Notice kind="error">{error}</Notice>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => router.back()} className={buttonClass("secondary", "md", "h-11 sm:h-9")}>
          Cancel
        </button>
        <button disabled={busy} className={buttonClass("primary", "md", "h-11 sm:h-9")}>
          {busy ? "Saving..." : editing ? "Save changes" : "Add child"}
        </button>
      </div>
    </form>
  );
}
