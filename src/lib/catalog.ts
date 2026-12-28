import { after } from "next/server";
import { query } from "./db";
import { ROOT_ID, scanDrive } from "./drive/client";
import { buildCatalog, type Catalog, type NamedFile } from "./drive/catalog";
import { createFileList } from "./file-list";

// On globalThis, so that every page's bundle shares one copy.
const shared = globalThis as { bhaktiFileList?: ReturnType<typeof createFileList> };

/**
 * The names of everything in the archive; null while there is none yet, or no
 * database, as in a preview build. An old one is rebuilt after the response.
 */
export async function getCatalog(): Promise<Catalog | null> {
  if (!process.env.DATABASE_URL) return null;
  const list = (shared.bhaktiFileList ??= createFileList(query, async (builtAt) =>
    buildCatalog((await scanDrive()) as NamedFile[], ROOT_ID, builtAt),
  ));
  const catalog = await list.read();
  if (list.isStale(catalog)) after(() => list.rebuild());
  return catalog;
}
