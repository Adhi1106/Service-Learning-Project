// Small helpers shared by the API routes. Owner: B1.
import type { z } from "zod";
import { MutationError } from "./mutations";

export function fail(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

/** Reads the JSON body and checks it against a Zod schema. */
export async function readBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<{ data: z.infer<T> } | { error: Response }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { error: fail("The request was not valid JSON.") };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue.path.length ? `${issue.path.join(".")}: ` : "";
    return { error: fail(`${where}${issue.message}`) };
  }
  return { data: parsed.data };
}

/** Runs a write and turns a MutationError (not found, already exists) into an error response. */
export function attempt<T>(write: () => T): { data: T } | { error: Response } {
  try {
    return { data: write() };
  } catch (err) {
    if (err instanceof MutationError) return { error: fail(err.message, err.status) };
    throw err;
  }
}

/** The numeric id in a route like /api/items/:id, or null. */
export function idParam(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}
