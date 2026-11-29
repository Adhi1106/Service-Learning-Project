import { attempt, fail, idParam, readBody } from "@/lib/api";
import { apiUser } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { updateStudent } from "@/lib/mutations";
import { StudentChangesSchema, dateProblems } from "@/lib/schemas";

// PATCH /api/students/:id: change a child's details. Manager only.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const id = idParam((await params).id);
  if (!id) return fail("That child does not exist.", 404);
  const body = await readBody(request, StudentChangesSchema);
  if ("error" in body) return body.error;
  const problem = dateProblems(body.data, todayStr());
  if (problem) return fail(problem);

  const result = attempt(() => updateStudent(getDb(), id, body.data));
  if ("error" in result) return result.error;
  return Response.json({ id });
}
