/**
 * How this browser likes the pages; the first of each is the usual. A choice is
 * kept on <html> as data-photos and so on, and gallery.css follows it.
 */
export const CHOICES = {
  photos: ["grid", "list"],
  size: ["medium", "small", "large"],
  folders: ["shown", "hidden"],
} as const;
export type ViewName = keyof typeof CHOICES;
export type ViewChoice<N extends ViewName> = (typeof CHOICES)[N][number];

/**
 * Under which name a choice is stored. Only admins can choose the list now, in
 * the settings: under a new name, so that no one stays in one chosen before.
 */
const KEYS: Record<ViewName, string> = { photos: "photos-view", size: "size", folders: "folders" };

const has = (name: ViewName, value: string | null) => (CHOICES[name] as readonly (string | null)[]).includes(value);

/** Storage may be switched off: a choice then lasts until the page is reloaded. */
function quietly<T>(work: () => T): T | undefined {
  try {
    return work();
  } catch {
    return undefined;
  }
}

/** Smallest first, as the fingers go apart. */
const BY_SIZE = ["small", "medium", "large"] as const;

/** The size after two fingers have come to `ratio` times their first distance. */
export function pinched(size: ViewChoice<"size">, ratio: number): ViewChoice<"size"> {
  const step = ratio >= 1.35 ? 1 : ratio <= 0.74 ? -1 : 0;
  return BY_SIZE[BY_SIZE.indexOf(size) + step] ?? size;
}

/** What the member set as the usual. */
export function usualView<N extends ViewName>(name: N): ViewChoice<N> {
  const kept = quietly(() => localStorage.getItem(KEYS[name])) ?? null;
  return (has(name, kept) ? kept : CHOICES[name][0]) as ViewChoice<N>;
}

/** For now: until the site is closed. */
export function changeView<N extends ViewName>(name: N, choice: ViewChoice<N>) {
  document.documentElement.dataset[name] = choice;
  quietly(() => sessionStorage.setItem(KEYS[name], choice));
}

/** From now on. What was changed for now gives way. */
export function setUsualView<N extends ViewName>(name: N, choice: ViewChoice<N>) {
  document.documentElement.dataset[name] = choice;
  quietly(() => sessionStorage.removeItem(KEYS[name]));
  quietly(() => localStorage.setItem(KEYS[name], choice));
}

/** Runs in the head, before anything is painted, so that nothing jumps. */
export const VIEW_SCRIPT = `(function(){var c=${JSON.stringify(CHOICES)},k=${JSON.stringify(KEYS)};try{for(var n in c){var v=sessionStorage.getItem(k[n]);if(c[n].indexOf(v)<0)v=localStorage.getItem(k[n]);if(c[n].indexOf(v)>0)document.documentElement.dataset[n]=v}}catch(e){}})()`;
