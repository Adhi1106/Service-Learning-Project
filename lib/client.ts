// Browser-side helper for the forms: send JSON, get back the data or a
// readable error. Never throws.

export type SendResult<T> = { ok: true; data: T } | { ok: false; error: string };

export async function sendJson<T = Record<string, unknown>>(url: string, method: "POST" | "PATCH" | "PUT", body: unknown): Promise<SendResult<T>> {
  try {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const raw: string = data.error ?? "Could not save. Try again.";
      // "health.bloodGroup: Choose a blood group." -> "Choose a blood group."
      return { ok: false, error: raw.replace(/^[\w.]+: /, "") };
    }
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Could not reach CareTrack. Check the connection and try again." };
  }
}

/** "12.5" -> 12.5, "" -> null. */
export function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : NaN;
}
