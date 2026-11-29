import { AppShell } from "@/components/AppShell";
import { IconBox, IconClipboard, IconHome, IconUsers } from "@/components/icons";
import type { NavItem } from "@/components/NavLinks";
import { requireRole } from "@/lib/auth";

// Everything under /warden is the warden's app, built for a phone first. There
// is no link to alerts or health cases here, and the server refuses them for
// this role.
export default async function WardenLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("warden");
  const nav: NavItem[] = [
    { href: "/warden", label: "Today", icon: <IconHome size={19} /> },
    { href: "/warden/attendance", label: "Attendance", icon: <IconClipboard size={19} /> },
    { href: "/warden/stock", label: "Store", icon: <IconBox size={19} /> },
    { href: "/warden/students", label: "Children", icon: <IconUsers size={19} /> },
  ];
  return (
    <AppShell user={user} home="/warden" roleLabel="Warden" nav={nav} tabs={nav}>
      {children}
    </AppShell>
  );
}
