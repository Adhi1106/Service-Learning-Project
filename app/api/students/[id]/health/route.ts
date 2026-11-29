import { attempt, fail, idParam, readBody } from "@/lib/api";
import { apiUser } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { upsertHealthRecord } from "@/lib/mutations";
import { HealthRecordSchema } from "@/lib/schemas";

// PUT /api/students/:id/health: write a child's health record. Manager only.
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const id = idParam((await params).id);
  if (!id) return fail("That child does not exist.", 404);
  const body = await readBody(request, HealthRecordSchema);
  if ("error" in body) return body.error;
  if (body.data.lastCheckup && body.data.lastCheckup > todayStr()) return fail("The check-up date cannot be in the future.");

  const result = attempt(() => upsertHealthRecord(getDb(), id, body.data));
  if ("error" in result) return result.error;
  return Response.json({ studentId: id });
}
