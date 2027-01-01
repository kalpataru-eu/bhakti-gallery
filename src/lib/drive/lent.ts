import { createHash } from "node:crypto";
import { FOLDER, SHORTCUT } from "./library";
import type { NamedFile } from "./catalog";
import type { DriveApi, RawFile } from "./types";

/** "Книги/Аудио Книги" in the archive. Its books are shortcuts to folders of another shared drive. */
const SHELF_ID = "1BrOrVM7jGNThajb3pRHB3aC4rDhqx3wZ";

/**
 * The only folders outside the root that are shown, as if they were in the
 * shelf. Anyone who has their id can open them and this repository is public,
 * so here are only the SHA-256 sums of the ids.
 */
const LENT = new Set([
  "1760f519eb21cae214869cd770ca4cc48acaa856a660b5b94182348b675ce4f7", // Шридхара Махарадж
  "a365ba8b02539bfdcc9b2f46517a3eb3817f9f3851cfde970be49575188009b3", // Нараян Махарадж
  "d0cf47770d22785c5931d4e5079886990586feb5069f785560df8ac939683d12", // Шрила Прабхупад
  "b862a1df85680f9c087b0db992f60541a80ba70ecfed6314d0befbb29d65d735", // Садху Махарадж
  "74720c98353013d9630d400841b8d5bdc0e476bf211834573040b82a626ef3fc", // Ваишнава етикет
  "6b3ee14f93ff3f0a51b895646990f2ecb910e910d86b4551781327ae327c0c97", // Махабхарата
  "6238f15e5208f5669839f0f120f0455f3178fc90cd2e4abf56e1f701d4787e83", // Шри Шикшаштака
  "be4c4320c24d49e64c52e86734a5948c0c095b5d22f2f0d2aa2c26abff8e93e9", // Бхактивинод Тхакур
  "34fb25237011ffa050b8225e12fe4d904cca3408e8d4b6f9c4fd765434c5f729", // Чайтаня Чаритамрита
  "671a07902df307544ffa7cce41d83ccfe449b3f0ed87baef99a89c8f66a82c28", // Рамаяна
  "2afd976554c2ff5a3874eae3d71a12c5dff28caca9cf6afa824286112682cbab", // Брахма самхита
  "7697475c9c1f65bb68a45e0d36425de65a6e632a5ea8f4357ce665b13a89035c", // Гурудев Тиртха Махарадж
]);
// Few, for Drive refuses an account that asks too much at once.
const PARALLEL = 4;

export type Lending = { shelfId: string; isLent: (id: string) => boolean };

export const LENDING: Lending = {
  shelfId: SHELF_ID,
  isLent: (id) => LENT.has(createHash("sha256").update(id).digest("hex")),
};

const lentTarget = (file: Pick<RawFile, "mimeType" | "shortcutDetails">, { isLent }: Lending) => {
  const id = file.mimeType === SHORTCUT ? file.shortcutDetails?.targetId : null;
  return id && isLent(id) ? id : null;
};

/**
 * Drive, with the lent folders in the shelf in place of the shortcuts to them.
 * Asked for a single file of another drive, Drive does not say which folder it
 * is in; `parentOf` knows it from the file list, which is walked from the top.
 * What it does not know has no parent, so it is outside the root and not shown.
 */
export function withLent(
  api: DriveApi,
  parentOf: (id: string) => Promise<string | undefined>,
  lending: Lending = LENDING,
): DriveApi {
  async function get(id: string): Promise<RawFile | null> {
    const file = await api.get(id);
    if (!file) return null;
    if (lending.isLent(id)) return { ...file, parents: [lending.shelfId] };
    if (file.parents?.length) return file;
    const parent = await parentOf(id);
    return parent ? { ...file, parents: [parent] } : file;
  }

  return {
    get,
    async list(folderId, pageToken) {
      const page = await api.list(folderId, pageToken);
      if (folderId !== lending.shelfId) return page;
      const files = await Promise.all(
        page.files.map(async (file) => {
          const target = lentTarget(file, lending);
          // One that is gone stays a shortcut that leads nowhere.
          return (target && (await get(target))) || file;
        }),
      );
      return { ...page, files };
    },
  };
}

/**
 * The lent folders and everything in them, for a scan that holds only what is
 * in the archive's own drive. A folder no longer lent to us is left out; any
 * other failure is thrown, for half a list would hide books.
 */
export async function scanLent(
  scan: NamedFile[],
  get: (id: string) => Promise<RawFile | null>,
  children: (folderId: string) => Promise<NamedFile[]>,
  lending: Lending = LENDING,
): Promise<NamedFile[]> {
  const found = new Map<string, NamedFile>();
  let level: string[] = [];
  for (const file of scan) {
    const target = file.parents?.[0] === lending.shelfId ? lentTarget(file, lending) : null;
    if (!target || found.has(target)) continue;
    const folder = await get(target);
    if (!folder || folder.trashed || folder.mimeType !== FOLDER) {
      console.error("A lent folder cannot be read:", file.name);
      continue;
    }
    found.set(target, { id: target, name: folder.name, mimeType: FOLDER, parents: [lending.shelfId] });
    level.push(target);
  }
  while (level.length) {
    const next: string[] = [];
    const queue = level.values();
    await Promise.all(
      Array.from({ length: PARALLEL }, async () => {
        for (const folderId of queue) {
          for (const file of await children(folderId)) {
            if (found.has(file.id)) continue;
            found.set(file.id, { ...file, parents: [folderId] });
            if (file.mimeType === FOLDER) next.push(file.id);
          }
        }
      }),
    );
    level = next;
  }
  return [...found.values()];
}
