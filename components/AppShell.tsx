// The frame around every signed-in page, for both roles. Owner: F1.
//
//  laptop (1024px and up)          phone and tablet
//  +--------+-----------------+    +-------------------------+
//  | name   | page            |    | name               menu |  sticky top bar
//  | nav    |                 |    | page                    |
//  |        |                 |    |                         |
//  | theme  |                 |    | [tabs] (warden only)    |  fixed bottom tabs
//  | user   |                 |    +-------------------------+
//  +--------+-----------------+
//
// The page itself sits in a column of at most 1280px beside the sidebar, with
// 16px side margins on a phone, 24px on a tablet and 32px on a laptop.

import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { THEME_COOKIE, parseTheme } from "@/lib/theme";
import type { User } from "@/lib/types";
import { LogoutButton } from "./LogoutButton";
import { MobileMenu } from "./MobileMenu";
import { NavList, TabBar, type NavItem } from "./NavLinks";
import { ThemeSwitch } from "./ThemeSwitch";
import { Avatar, cx } from "./ui";

function Wordmark({ href }: { href: string }) {
  return (
    <Link href={href} className="block min-w-0 rounded-md">
      <span className="block text-[15px] font-semibold leading-5 tracking-[-0.01em] text-ink">CareTrack</span>
      <span className="block truncate text-xs leading-4 text-muted">Grace and Light Trust, Hoskote</span>
    </Link>
  );
}

export async function AppShell({
  user,
  home,
  roleLabel,
  nav,
  tabs,
  children,
}: {
  user: User;
  home: string;
  roleLabel: string;
  nav: NavItem[];
  /** Bottom tabs on a phone. Without them the phone uses the menu only. */
  tabs?: NavItem[];
  children: ReactNode;
}) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line px-3 pb-3 pt-5 lg:flex">
        <div className="px-2.5">
          <Wordmark href={home} />
        </div>
        <div className="mt-7 flex-1 overflow-y-auto">
          <NavList items={nav} />
        </div>
        <div className="space-y-3 pt-3">
          <ThemeSwitch initial={theme} />
          <div className="flex items-center gap-2.5 rounded-md px-1.5 py-1">
            <Avatar name={user.name} size="sm" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13px] font-medium text-ink">{user.name}</p>
              <p className="text-xs text-muted">{roleLabel}</p>
            </div>
            <LogoutButton iconOnly className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-raised hover:text-ink" />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-ground px-4 sm:px-6 lg:hidden">
          <Wordmark href={home} />
          <MobileMenu items={nav} theme={theme} userName={user.name} roleLabel={roleLabel} />
        </header>
        <main className={cx("mx-auto w-full max-w-[1280px] px-4 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12 lg:pt-8", tabs ? "pb-28" : "pb-12")}>
          {children}
        </main>
        {tabs && <TabBar items={tabs} />}
      </div>
    </div>
  );
}
