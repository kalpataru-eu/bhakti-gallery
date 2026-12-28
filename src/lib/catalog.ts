import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { after } from "next/server";
import { ROOT_ID, scanDrive } from "./drive/client";
import { buildCatalog, type Catalog, type NamedFile } from "./drive/catalog";

const MAX_AGE_MS = 60 * 60 * 1000;
// A trial: the list of names is kept on the developer's machine only. Where it
// lives in production is not decided, so there the pages work without it.
const FILE = join(process.cwd(), "node_modules", ".cache", "bhakti-catalog.json");

type Held = { catalog?: Catalog; building?: Promise<void> };
const held = ((globalThis as { bhaktiCatalog?: Held }).bhaktiCatalog ??= {});

async function rebuild() {
  held.building ??= (async () => {
    try {
      const builtAt = Date.now();
      held.catalog = buildCatalog((await scanDrive()) as NamedFile[], ROOT_ID, builtAt);
      await mkdir(dirname(FILE), { recursive: true });
      await writeFile(FILE, JSON.stringify(held.catalog));
    } catch (error) {
      console.error("Catalog build failed", (error as Error).name);
    } finally {
      held.building = undefined;
    }
  })();
  await held.building;
}

/** The names of everything in the archive; null while there is none yet. */
export async function getCatalog(): Promise<Catalog | null> {
  if (process.env.NODE_ENV !== "development") return null;
  if (!held.catalog) {
    try {
      held.catalog = JSON.parse(await readFile(FILE, "utf8")) as Catalog;
    } catch {
      // Not built yet.
    }
  }
  if (!held.catalog || Date.now() - held.catalog.builtAt > MAX_AGE_MS) after(rebuild);
  return held.catalog ?? null;
}
