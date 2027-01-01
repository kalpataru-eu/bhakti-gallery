import { ahead } from "./ahead";
import { audioUrl } from "./player";

/** How long after the tap the player may still start by itself. */
const FRESH_MS = 60_000;

let element: HTMLAudioElement | undefined;
let tapped: { id: string; at: number } | undefined;

/**
 * The one audio element of the site. An iPhone lets a page start sound only
 * inside a tap, but an element once started so may be started again at any time.
 * The tap is on a link and the player is on the next page, so both use this one.
 * It is in no page's markup, and goes on playing from one page to another.
 */
export function sharedAudio(): HTMLAudioElement {
  if (!element) {
    element = new Audio();
    element.preload = "metadata";
    // In the document, where the count of listening looks for it.
    document.body.append(element);
  }
  return element;
}

/** Whether this is the recording's address, on the site or as a copy got ahead. */
export const isOf = (id: string, src: string) =>
  !!src && (src === ahead.url(id) || new URL(src, "http://site").pathname === audioUrl(id));

/** Whether the element has this recording, and it is not broken. */
export function holds(id: string, audio: { src: string; error: unknown } = sharedAudio()): boolean {
  return !audio.error && isOf(id, audio.src);
}

/** Which recording a link opens; null if it opens anything else. */
export function recordingOf(href: string): string | null {
  const id = /^\/a\/([^/]+)\/?$/.exec(new URL(href, "http://site").pathname)?.[1];
  return id ? decodeURIComponent(id) : null;
}

/** Call inside the tap. Silent, unless it is the recording already there: the player decides where to start from. */
export function tapAudio(id: string, audio = sharedAudio()) {
  tapped = { id, at: Date.now() };
  if (holds(id, audio)) return void audio.play().catch(() => {});
  audio.src = ahead.url(id);
  audio.play().catch(() => {}); // refused at once by the pause below
  audio.pause();
}

/** Whether the member has just tapped this recording. True once for each tap. */
export function takeTap(id: string): boolean {
  const fresh = tapped?.id === id && Date.now() - tapped.at < FRESH_MS;
  if (fresh) tapped = undefined;
  return fresh;
}
