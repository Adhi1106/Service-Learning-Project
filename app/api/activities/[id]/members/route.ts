import { attempt, fail, idParam, readBody } from "@/lib/api";
import { apiUser } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { addActivityMember, removeActivityMember } from "@/lib/mutations";
import { ActivityMemberSchema } from "@/lib/schemas";

// POST /api/activities/:id/members  { studentId }: add a child. Manager only.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const id = idParam((await params).id);
  if (!id) return fail("That activity does not exist.", 404);
  const body = await readBody(request, ActivityMemberSchema);
  if ("error" in body) return body.error;

  const result = attempt(() => addActivityMember(getDb(), id, body.data.studentId, todayStr()));
  if ("error" in result) return result.error;
  return Response.json({ activityId: id, studentId: body.data.studentId }, { status: 201 });
}

// DELETE /api/activities/:id/members?student=12: take a child out. Manager only.
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const id = idParam((await params).id);
  const studentId = idParam(new URL(request.url).searchParams.get("student") ?? "");
  if (!id || !studentId) return fail("That child is not in this activity.", 404);

  const result = attempt(() => removeActivityMember(getDb(), id, studentId));
  if ("error" in result) return result.error;
  return Response.json({ activityId: id, studentId });
}
