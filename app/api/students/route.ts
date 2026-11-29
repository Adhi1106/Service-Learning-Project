import { attempt, fail, readBody } from "@/lib/api";
import { apiUser } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { createStudent } from "@/lib/mutations";
import { listStudents } from "@/lib/queries";
import { NewStudentSchema, dateProblems } from "@/lib/schemas";

// Basic details only (name, class, room). No health information.
export async function GET(request: Request) {
  const auth = await apiUser("manager", "warden");
  if ("error" in auth) return auth.error;
  const className = new URL(request.url).searchParams.get("class") ?? undefined;
  return Response.json({ students: listStudents(className) });
}

// POST /api/students: add a child (with a health record). Manager only.
export async function POST(request: Request) {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const body = await readBody(request, NewStudentSchema);
  if ("error" in body) return body.error;
  const problem = dateProblems(body.data, todayStr());
  if (problem) return fail(problem);

  const result = attempt(() => createStudent(getDb(), body.data));
  if ("error" in result) return result.error;
  return Response.json(result.data, { status: 201 });
}
