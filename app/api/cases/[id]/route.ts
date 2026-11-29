import { z } from "zod";
import { attempt, fail, idParam, readBody } from "@/lib/api";
import { apiUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { deleteHealthCase, updateHealthCase } from "@/lib/mutations";
import { CASE_STATUSES } from "@/lib/types";

const Body = z
  .object({ status: z.enum(CASE_STATUSES).optional(), notes: z.string().max(2000).optional() })
  .refine((b) => b.status !== undefined || b.notes !== undefined, "Nothing to change.");

// PATCH /api/cases/:id  { status?, notes? }: manager only.
// A case moves one step at a time, forward or back:
// Open <-> Scheduled <-> Under treatment <-> Resolved.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const body = await readBody(request, Body);
  if ("error" in body) return body.error;
  const id = idParam((await params).id);
  if (!id) return fail("That health case does not exist.", 404);

  const result = attempt(() => updateHealthCase(getDb(), id, body.data));
  if ("error" in result) return result.error;
  return Response.json({ id, status: result.data });
}

// DELETE /api/cases/:id: remove a case opened by mistake. Manager only.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const id = idParam((await params).id);
  if (!id) return fail("That health case does not exist.", 404);

  const result = attempt(() => deleteHealthCase(getDb(), id));
  if ("error" in result) return result.error;
  return Response.json({ id, deleted: true });
}
