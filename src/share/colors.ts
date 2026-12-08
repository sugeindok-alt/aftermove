import type { BoardTheme } from "../components/Board";
/** The current theme's square colours, for drawing outside the DOM board. */
export function boardColors(theme: BoardTheme) {
  const css = getComputedStyle(document.documentElement);
  return {
    light: css.getPropertyValue(`--theme-${theme}-light`).trim() || "#e9e4d4",
    dark: css.getPropertyValue(`--theme-${theme}-dark`).trim() || "#8f9a74",
  };
}
