import { ownedBy } from "./collections";
import type { Query } from "./db";
import type { Catalog, CatalogFile, CatalogFolder } from "./drive/catalog";

// The start page waits for it.
const TIMEOUT_MS = 3_000;

const TABLES = { folder: "favorite_folders", file: "favorite_files" } as const;
type What = keyof typeof TABLES;

/** The folders and files a member marked with a heart. Every statement looks only at those of who asks. */
export function createFavorites(query: Query) {
  const all = async (what: What, by: string): Promise<string[]> =>
    (
      await query<{ id: string }>(
        `select ${what} as id from ${TABLES[what]} where ${ownedBy(TABLES[what])} group by ${what} order by max(created_at) desc`,
        [by.toLowerCase()],
        TIMEOUT_MS,
      )
    ).map(({ id }) => id);
  return {
    /** Newest first. */
    folders: (by: string) => all("folder", by),
    files: (by: string) => all("file", by),

    async set(what: What, by: string, id: string, on: boolean): Promise<void> {
      await query(
        on
          ? `insert into ${TABLES[what]} (owner, ${what}) values ($1, $2) on conflict do nothing`
          : `delete from ${TABLES[what]} where ${ownedBy(TABLES[what])} and ${what} = $2`,
        [by.toLowerCase(), id],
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

export function knownFiles(ids: string[], catalog: Catalog | null): CatalogFile[] {
  if (!ids.length) return [];
  const byId = new Map(catalog?.files.map((file) => [file.id, file]));
  return ids.flatMap((id) => byId.get(id) ?? []);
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

export async function favoriteFiles(query: Query, by: string): Promise<string[]> {
  try {
    return await createFavorites(query).files(by);
  } catch (error) {
    console.error("favorites: could not read", (error as Error).name);
    return [];
  }
}
