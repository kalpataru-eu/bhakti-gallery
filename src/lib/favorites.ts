import { ownedBy } from "./collections";
import type { Query } from "./db";
import type { Catalog, CatalogFolder } from "./drive/catalog";

// The start page waits for it.
const TIMEOUT_MS = 3_000;

/** The folders a member marked with a heart. Every statement looks only at those of who asks. */
export function createFavorites(query: Query) {
  const MINE = ownedBy("favorite_folders");
  return {
    /** Newest first. */
    folders: async (by: string): Promise<string[]> =>
      (
        await query<{ folder: string }>(
          `select folder from favorite_folders where ${MINE} group by folder order by max(created_at) desc`,
          [by.toLowerCase()],
          TIMEOUT_MS,
        )
      ).map(({ folder }) => folder),

    async set(by: string, folder: string, on: boolean): Promise<void> {
      await query(
        on
          ? "insert into favorite_folders (owner, folder) values ($1, $2) on conflict do nothing"
          : `delete from favorite_folders where ${MINE} and folder = $2`,
        [by.toLowerCase(), folder],
        TIMEOUT_MS,
      );
    },
  };
}

/** Those that are in the archive now, in the order given. */
export function knownFolders(ids: string[] | null, catalog: Catalog | null): CatalogFolder[] {
  const byId = new Map(catalog?.folders.map((folder) => [folder.id, folder]));
  return (ids ?? []).flatMap((id) => byId.get(id) ?? []);
}

/** For a page that must be shown even when the database does not answer; null then. */
export async function favoriteFolders(query: Query, by: string): Promise<string[] | null> {
  try {
    return await createFavorites(query).folders(by);
  } catch (error) {
    console.error("favorites: could not read", (error as Error).name);
    return null;
  }
}
