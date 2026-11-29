import { AppShell } from "@/components/AppShell";
import { IconBell, IconBox, IconClipboard, IconDashboard, IconHeart, IconStar, IconUsers } from "@/components/icons";
import { requireRole } from "@/lib/auth";
import { todayStr } from "@/lib/dates";
import { getDb } from "@/lib/db";

// Everything under /manager is for the manager only.
export default async function ManagerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("manager");
  const db = getDb();
  const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  const openAlerts = count("SELECT COUNT(*) AS n FROM alerts WHERE status = 'open'");
  const openCases = count("SELECT COUNT(*) AS n FROM health_cases WHERE status = 'open'");
  // Overdue specialist consultations need action too, so they count on Health cases.
  const overdueVisits = (db.prepare("SELECT COUNT(*) AS n FROM health_records WHERE next_consultation < ?").get(todayStr()) as { n: number }).n;

  return (
    <AppShell
      user={user}
      home="/manager"
      roleLabel="Manager"
      nav={[
        { href: "/manager", label: "Overview", icon: <IconDashboard size={17} /> },
        { href: "/manager/alerts", label: "Alerts", icon: <IconBell size={17} />, count: openAlerts, countLabel: "new alerts" },
        { href: "/manager/cases", label: "Health cases", icon: <IconHeart size={17} />, count: openCases + overdueVisits, countLabel: "cases not yet scheduled or consultations overdue" },
        { href: "/manager/attendance", label: "Attendance", icon: <IconClipboard size={17} /> },
        { href: "/manager/students", label: "Children", icon: <IconUsers size={17} /> },
        { href: "/manager/activities", label: "Activities", icon: <IconStar size={17} /> },
        { href: "/manager/stock", label: "Stock", icon: <IconBox size={17} /> },
      ]}
    >
      {children}
    </AppShell>
  );
}
