/** Dark unless this browser was told otherwise; the colours are in globals.css. */
export type Theme = "dark" | "light";

const KEY = "theme";
// The background of each, for the bar a phone draws around the page.
const BAR: Record<Theme, string> = { dark: "#121212", light: "#ffffff" };

/** What the page shows now. */
export const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === "light" ? "light" : "dark";

/** Changes the page and, where the browser allows it, remembers the choice. */
export function chooseTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[theme]);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage is switched off: the choice lasts until the page is reloaded.
  }
}

/**
 * Runs in the head, before anything is painted, so that a light page does not
 * flash dark. It makes the meta tag itself, as React would put its own back.
 */
export const THEME_SCRIPT = `(function(){var t="dark";try{if(localStorage.getItem("${KEY}")==="light")t="light"}catch(e){}document.documentElement.dataset.theme=t;var m=document.createElement("meta");m.name="theme-color";m.content=t==="light"?"${BAR.light}":"${BAR.dark}";document.head.appendChild(m)})()`;
