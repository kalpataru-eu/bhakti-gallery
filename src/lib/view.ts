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

/** Runs in the head, before anything is painted, so that nothing jumps. */
export const VIEW_SCRIPT = `(function(){var c=${JSON.stringify(CHOICES)};try{for(var n in c){var v=localStorage.getItem(n);if(c[n].indexOf(v)>0)document.documentElement.dataset[n]=v}}catch(e){}})()`;
