import { attempt, fail, idParam } from "@/lib/api";
import { apiUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { markReminderDone } from "@/lib/mutations";

// PATCH /api/reminders/:id: the warden ticks a reminder off. Warden only.
export async function PATCH(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser("warden");
  if ("error" in auth) return auth.error;
  const id = idParam((await params).id);
  if (!id) return fail("That reminder does not exist.", 404);

  const result = attempt(() => markReminderDone(getDb(), id));
  if ("error" in result) return result.error;
  return Response.json({ id, done: true });
}
