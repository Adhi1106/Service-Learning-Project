import { attempt } from "@/lib/api";
import { apiUser } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { remindWarden } from "@/lib/mutations";
import { classAttendanceStatus, sortedClasses } from "@/lib/queries";

// POST /api/reminders: the manager reminds the warden about today's classes
// that are not marked yet. The server works out which classes those are.
export async function POST() {
  const auth = await apiUser("manager");
  if ("error" in auth) return auth.error;
  const today = todayStr();
  const status = classAttendanceStatus(today);
  const unmarked = sortedClasses().filter((c) => (status[c]?.marked ?? 0) < (status[c]?.total ?? 0));

  const result = attempt(() => remindWarden(getDb(), auth.user.id, today, unmarked, sortedClasses().length));
  if ("error" in result) return result.error;
  return Response.json(result.data, { status: 201 });
}
