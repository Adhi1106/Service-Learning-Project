import { attempt, readBody } from "@/lib/api";
import { apiUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { openHealthCase } from "@/lib/mutations";
import { listCases } from "@/lib/queries";
import { NewCaseSchema } from "@/lib/schemas";

// GET /api/cases: manager only. The warden gets 403.
export async function GET() {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  return Response.json({ cases: listCases() });
}

// POST /api/cases: open a health case by hand (not raised by a rule). Manager only.
export async function POST(request: Request) {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const body = await readBody(request, NewCaseSchema);
  if ("error" in body) return body.error;

  const result = attempt(() => openHealthCase(getDb(), body.data));
  if ("error" in result) return result.error;
  return Response.json(result.data, { status: 201 });
}
