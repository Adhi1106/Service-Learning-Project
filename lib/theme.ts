// Light, dark, or follow the device. Stored in a cookie so the server can
// render the right theme on the first paint (no flash of the wrong colours).

export const THEME_COOKIE = "theme";
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export function parseTheme(value: string | undefined): Theme {
  return value === "light" || value === "dark" ? value : "system";
}
