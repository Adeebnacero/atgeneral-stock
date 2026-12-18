export const THEMES = ["dark", "light", "system"] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_COOKIE = "atg-theme";

export function parseTheme(v: string | undefined | null): Theme {
  return THEMES.includes(v as Theme) ? (v as Theme) : "dark";
}
