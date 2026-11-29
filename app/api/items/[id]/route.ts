import { attempt, fail, idParam, readBody } from "@/lib/api";
import { apiUser } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { updateItem } from "@/lib/mutations";
import { ItemChangesSchema } from "@/lib/schemas";

// PATCH /api/items/:id: rename an item or change its category, unit or minimum
// level, then re-check the stock rules. Manager only.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const id = idParam((await params).id);
  if (!id) return fail("That item does not exist.", 404);
  const body = await readBody(request, ItemChangesSchema);
  if ("error" in body) return body.error;

  const result = attempt(() => updateItem(getDb(), id, body.data, todayStr()));
  if ("error" in result) return result.error;
  return Response.json({ id });
}
