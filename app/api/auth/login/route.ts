import { z } from "zod";
import { readBody, fail } from "@/lib/api";
import { checkLogin, homeFor, startSession } from "@/lib/auth";

const Body = z.object({ username: z.string().min(1).max(50), password: z.string().min(1).max(200) });

export async function POST(request: Request) {
  const body = await readBody(request, Body);
  if ("error" in body) return body.error;

  try {
    const user = checkLogin(body.data.username, body.data.password);
    if (!user) return fail("Wrong username or password.", 401);

    await startSession(user.id);
    return Response.json({ name: user.name, role: user.role, home: homeFor(user.role) });
  } catch (err) {
    // Usually the database cannot be opened. Say so plainly instead of
    // sending an error page the sign-in form cannot read.
    const message = err instanceof Error ? err.message : String(err);
    console.error("Sign-in failed:", err);
    if (/better_sqlite3|bindings|NODE_MODULE_VERSION|was compiled against/i.test(message)) {
      return fail("CareTrack's database library is not installed for this computer. Stop CareTrack, run npm install, then start it again.", 500);
    }
    return fail(`CareTrack could not open its database (${message}). Stop CareTrack, run npm run db:reset, then start it again.`, 500);
  }
}
