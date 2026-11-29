"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "./ui";

export type NavItem = { href: string; label: string; short?: string; icon: ReactNode; count?: number; countLabel?: string };

/** True for the page itself and anything under it ("/manager/students/12" is under "Children"). */
function useIsActive() {
  const pathname = usePathname();
  return (href: string) => (href.split("/").length <= 2 ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
}

function Count({ n, label }: { n: number; label?: string }) {
  return (
    <span className="num ml-auto rounded bg-neg-bg px-1.5 text-xs font-medium leading-5 text-neg-ink" aria-label={label ? `${n} ${label}` : String(n)}>
      {n}
    </span>
  );
}

/** The sidebar list (laptop) and the list inside the phone menu. */
export function NavList({ items, large = false, onNavigate }: { items: NavItem[]; large?: boolean; onNavigate?: () => void }) {
  const isActive = useIsActive();
  return (
    <nav aria-label="Main">
      <ul className="space-y-0.5">
        {items.map((item) => {
          const active = isActive(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex items-center gap-2.5 rounded-md px-2.5 transition-colors",
                  large ? "h-12 text-base" : "h-8 text-sm",
                  active ? "bg-active font-medium text-ink" : "text-muted hover:bg-raised hover:text-ink",
                )}
              >
                <span className={active ? "text-ink" : "text-faint"}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
                {item.count ? <Count n={item.count} label={item.countLabel} /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Bottom tabs on a phone: four destinations in reach of a thumb. */
export function TabBar({ items }: { items: NavItem[] }) {
  const isActive = useIsActive();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto flex max-w-xl">
        {items.map((item) => {
          const active = isActive(item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx("flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors", active ? "text-ink" : "text-muted")}
              >
                <span className={cx("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-active")}>{item.icon}</span>
                {item.short ?? item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
