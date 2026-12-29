import type { CollectionKind } from "./collections";

/**
 * Files being chosen while the member goes from folder to folder. `to` is the
 * album or playlist they are for; without it that is asked at the end. `have`
 * is what it holds already.
 */
export type Picking = { kind: CollectionKind; to?: { id: string; name: string }; have: string[]; files: string[] };

/** One more file, or one less; what is there already stays as it is. */
export function toggled(picking: Picking, id: string): Picking {
  if (picking.have.includes(id)) return picking;
  const files = picking.files.includes(id) ? picking.files.filter((one) => one !== id) : [...picking.files, id];
  return { ...picking, files };
}

/** Choosing ends with the last file let go, unless an album waits to be filled. */
export const orNone = (picking: Picking): Picking | null => (picking.to || picking.files.length ? picking : null);

/** Whether nothing of the list is left to choose. */
export const allPicked = (picking: Picking, ids: string[]) => {
  const known = new Set([...picking.have, ...picking.files]);
  return ids.every((id) => known.has(id));
};

/** The whole list chosen or, if it is, let go. */
export function toggledAll(picking: Picking, ids: string[]): Picking {
  if (allPicked(picking, ids)) {
    const gone = new Set(ids);
    return { ...picking, files: picking.files.filter((id) => !gone.has(id)) };
  }
  const have = new Set(picking.have);
  return { ...picking, files: [...new Set([...picking.files, ...ids.filter((id) => !have.has(id))])] };
}

const isIds = (value: unknown) => Array.isArray(value) && value.every((id) => typeof id === "string");

/** What was kept in the browser; null if it is not in order. */
export function parsePicking(text: string | null): Picking | null {
  try {
    const value = JSON.parse(text ?? "null");
    const known = value?.kind === "album" || value?.kind === "playlist";
    const to = value?.to;
    const aimed = to === undefined || (typeof to?.id === "string" && typeof to?.name === "string");
    return known && aimed && isIds(value.have) && isIds(value.files) ? value : null;
  } catch {
    return null;
  }
}
