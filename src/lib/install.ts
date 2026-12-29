/** Chrome's offer to install the page; no other browser makes one. */
export type InstallOffer = Event & { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: string }> };
declare global {
  interface Window {
    installOffer?: InstallOffer | null;
  }
}

/** Sent when there may be something else to show. */
export const CHANGED = "installchange";
const KEY = "install";

/** Runs in the head: Chrome may make its offer before React is there to hear it. */
export const INSTALL_SCRIPT = `(function(){function s(o){window.installOffer=o;window.dispatchEvent(new Event("${CHANGED}"))}window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();s(e)});window.addEventListener("appinstalled",function(){s(null)})})()`;

/**
 * How this phone can install the site: with a button, by hand as on an iPhone,
 * or not at all, as on a computer or inside the installed app.
 */
export function installWay(): "button" | "ios" | null {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone || matchMedia("(display-mode: standalone)").matches) return null;
  // An iPad says it is a Mac, but a Mac has no touch screen.
  if (/iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)) return "ios";
  return /Android/.test(nav.userAgent) && window.installOffer ? "button" : null;
}

export function isDeclined(): boolean {
  try {
    return localStorage.getItem(KEY) === "no";
  } catch {
    return false;
  }
}

/** Closed in the gallery: not offered there again. The sign-in page still does. */
export function decline() {
  try {
    localStorage.setItem(KEY, "no");
  } catch {
    // Storage is switched off: it comes back with the next page load.
  }
}

/** Chrome's own window; an offer can be used only once. */
export async function install() {
  const offer = window.installOffer;
  if (!offer) return;
  window.installOffer = null;
  try {
    await offer.prompt();
    await offer.userChoice;
  } finally {
    window.dispatchEvent(new Event(CHANGED));
  }
}
