"use client";

import { useEffect, useState } from "react";
import type { Theme } from "@/lib/theme";
import { IconMenu, IconX } from "./icons";
import { LogoutButton } from "./LogoutButton";
import { NavList, type NavItem } from "./NavLinks";
import { ThemeSwitch } from "./ThemeSwitch";
import { Avatar } from "./ui";

/** The phone and tablet menu: a full-screen sheet with the pages, the theme and sign out. */
export function MobileMenu({ items, theme, userName, roleLabel }: { items: NavItem[]; theme: Theme; userName: string; roleLabel: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        className="-mr-2 inline-flex h-10 w-10 items-center justify-center rounded-md text-ink hover:bg-raised"
      >
        <IconMenu size={20} />
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 flex flex-col bg-ground lg:hidden">
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
            <span className="text-[15px] font-semibold">Menu</span>
            <button
              type="button"
              autoFocus
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="-mr-2 inline-flex h-10 w-10 items-center justify-center rounded-md hover:bg-raised"
            >
              <IconX size={20} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <NavList items={items} large onNavigate={() => setOpen(false)} />
          </div>
          <div className="space-y-4 border-t border-line px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-4">
            <ThemeSwitch initial={theme} />
            <div className="flex items-center gap-3">
              <Avatar name={userName} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{userName}</p>
                <p className="text-[13px] text-muted">{roleLabel}</p>
              </div>
              <LogoutButton className="inline-flex h-10 items-center gap-2 rounded-md border border-control px-3 text-sm font-medium hover:bg-raised" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
