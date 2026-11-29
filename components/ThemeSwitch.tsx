"use client";

import { useState } from "react";
import { THEME_COOKIE, type Theme } from "@/lib/theme";
import { IconMonitor, IconMoon, IconSun } from "./icons";
import { cx } from "./ui";

const OPTIONS: { value: Theme; label: string; icon: typeof IconSun }[] = [
  { value: "system", label: "Auto", icon: IconMonitor },
  { value: "light", label: "Light", icon: IconSun },
  { value: "dark", label: "Dark", icon: IconMoon },
];

/** Sets the theme on the page now and remembers it in the cookie the server reads. */
function applyTheme(next: Theme) {
  const root = document.documentElement;
  if (next === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", next);
  document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
}

/** Light, dark, or follow the device. Applies at once and is remembered for a year. */
export function ThemeSwitch({ initial, className = "" }: { initial: Theme; className?: string }) {
  const [theme, setTheme] = useState<Theme>(initial);

  function choose(next: Theme) {
    setTheme(next);
    applyTheme(next);
  }

  return (
    <div role="radiogroup" aria-label="Colour theme" className={cx("grid grid-cols-3 gap-0.5 rounded-md bg-raised p-0.5", className)}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => choose(value)}
            className={cx(
              "inline-flex h-8 items-center justify-center gap-1.5 rounded-[5px] text-[13px] font-medium transition-colors",
              selected ? "bg-surface text-ink shadow-[0_0_0_1px_var(--border)]" : "text-muted hover:text-ink",
            )}
          >
            <Icon size={14} />
            {label}
          </button>
        );
      })}
    </div>
  );
}
