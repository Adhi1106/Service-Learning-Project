import { attempt, fail, readBody } from "@/lib/api";
import { apiUser } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { createItem } from "@/lib/mutations";
import { NewItemSchema } from "@/lib/schemas";

// POST /api/items: add a store item, with its opening stock. Manager only.
export async function POST(request: Request) {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const body = await readBody(request, NewItemSchema);
  if ("error" in body) return body.error;
  const today = todayStr();
  if (body.data.expiryDate && body.data.expiryDate < today) return fail("The expiry date is already in the past.");

  const result = attempt(() => createItem(getDb(), body.data, auth.user.id, today));
  if ("error" in result) return result.error;
  return Response.json(result.data, { status: 201 });
}
