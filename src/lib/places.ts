import type { Query } from "./db";

const TIMEOUT_MS = 4_000;
export const MAX_PLACE = 100;

export type Place = { place: string; folder: string };

/** The place an admin typed for a folder. */
export function createPlaces(query: Query) {
  return {
    /** The place of the innermost folder that has one; `path` runs from the root down. */
    async find(path: string[]): Promise<Place | null> {
      const rows = await query<Place>("select folder, place from places where folder = any($1)", [path], TIMEOUT_MS);
      const places = new Map(rows.map((row) => [row.folder, row]));
      const own = path.findLast((id) => places.has(id));
      return own ? places.get(own)! : null;
    },
    /** An empty place removes it. The caller has checked who asks. */
    async set(by: string, folder: string, place: string): Promise<void> {
      if (!place) {
        await query("delete from places where folder = $1", [folder], TIMEOUT_MS);
        return;
      }
      await query(
        `insert into places (folder, place, set_by) values ($1, $2, $3)
         on conflict (folder) do update set place = excluded.place, set_by = excluded.set_by, set_at = now()`,
        [folder, place, by],
        TIMEOUT_MS,
      );
    },
  };
}
