import {
  isDriveId,
  type DriveApi,
  type Item,
  type Kind,
  type RawFile,
  type TypeFilter,
} from "./types";

export const FOLDER = "application/vnd.google-apps.folder";
export const SHORTCUT = "application/vnd.google-apps.shortcut";
const MAX_DEPTH = 50;
// Shortcuts resolved at once; each takes several Drive requests.
const PARALLEL = 5;

// Image types Drive makes no thumbnail for.
const HIDDEN = new Set([
  "image/x-coreldraw",
  "image/x-photoshop",
  "image/x-corelphotopaint",
]);
// Formats the browser cannot play.
export const OPEN_IN_DRIVE = new Set([
  "audio/x-ms-wma",
  "video/x-ms-wma",
  "audio/x-pn-realaudio",
  "audio/vnd.rn-realaudio",
  "audio/x-realaudio",
  "application/vnd.rn-realmedia",
]);

const collator = new Intl.Collator("bg", { numeric: true });

export function kindOf(mimeType: string): Kind | null {
  if (mimeType === FOLDER) return "folder";
  if (HIDDEN.has(mimeType)) return null;
  if (OPEN_IN_DRIVE.has(mimeType) || mimeType === "application/ogg") return "audio";
  if (mimeType.startsWith("image/")) return "photo";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  return null;
}

function toItem(file: RawFile): Item | null {
  const kind = kindOf(file.mimeType);
  if (!kind) return null;
  return {
    id: file.id,
    name: file.name,
    kind,
    mimeType: file.mimeType,
    size: file.size ? Number(file.size) : undefined,
    openInDrive: OPEN_IN_DRIVE.has(file.mimeType),
  };
}

function inOrder(items: Item[]): Item[] {
  return items.sort(
    (a, b) =>
      Number(b.kind === "folder") - Number(a.kind === "folder") ||
      collator.compare(a.name, b.name),
  );
}

async function mapLimit<T, R>(values: T[], map: (value: T) => Promise<R>) {
  const results: R[] = new Array(values.length);
  const queue = values.entries();
  const worker = async () => {
    for (const [i, value] of queue) results[i] = await map(value);
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return results;
}

type Entry = { item: Item; viaShortcut: boolean };

/** One entry per id, the real file winning over a shortcut to it. */
function unique(entries: Entry[]): Item[] {
  const byId = new Map<string, Entry>();
  for (const entry of entries) {
    const seen = byId.get(entry.item.id);
    if (!seen || (seen.viaShortcut && !entry.viaShortcut)) {
      byId.set(entry.item.id, entry);
    }
  }
  return [...byId.values()].map((entry) => entry.item);
}

/** Everything handed out here is the root or descends from it. */
export function createLibrary(api: DriveApi, rootId: string) {
  async function get(id: string): Promise<RawFile | null> {
    if (!isDriveId(id)) return null;
    const file = await api.get(id);
    return file && !file.trashed ? file : null;
  }

  /** The folders from the root down to the file's parent, or null if outside. */
  async function ancestors(file: RawFile): Promise<RawFile[] | null> {
    const chain: RawFile[] = [];
    const seen = new Set([file.id]);
    let current = file;
    while (current.id !== rootId) {
      const parentId = current.parents?.[0];
      if (!parentId || seen.has(parentId) || chain.length >= MAX_DEPTH) return null;
      seen.add(parentId);
      const parent = await get(parentId);
      if (!parent || parent.mimeType !== FOLDER) return null;
      chain.unshift(parent);
      current = parent;
    }
    return chain;
  }

  /**
   * A shortcut stands for its target, under the shortcut's name. The caller has
   * already checked that the shortcut itself is inside the root.
   */
  async function follow(file: RawFile) {
    if (file.mimeType !== SHORTCUT) return null;
    const targetId = file.shortcutDetails?.targetId;
    const target = targetId ? await get(targetId) : null;
    if (!target || target.mimeType === SHORTCUT) return null;
    const chain = await ancestors(target);
    return chain && { file: target, chain };
  }

  /** `file` is the target of a shortcut, `name` what the id is called. */
  async function resolve(id: string) {
    const file = await get(id);
    const chain = file && (await ancestors(file));
    if (!file || !chain) return null;
    if (file.mimeType !== SHORTCUT) return { file, chain, name: file.name };
    const target = await follow(file);
    return target && { ...target, name: file.name };
  }

  /** One page of a folder that is already known to be inside the root. */
  async function page(folderId: string, pageToken?: string) {
    const { files, nextPageToken } = await api.list(folderId, pageToken);
    const entries = await mapLimit(files, async (file): Promise<Entry | null> => {
      // A page token is opaque: trust only what really sits in this folder.
      if (file.trashed || !file.parents?.includes(folderId)) return null;
      const viaShortcut = file.mimeType === SHORTCUT;
      let shown = file;
      if (viaShortcut) {
        const target = await follow(file);
        // A target from this folder is listed itself, maybe on another page.
        if (!target || target.file.parents?.includes(folderId)) return null;
        shown = { ...target.file, name: file.name };
      }
      const item = toItem(shown);
      return item && { item, viaShortcut };
    });
    return {
      entries: entries.filter((entry) => entry !== null),
      next: nextPageToken,
    };
  }

  /** Drive refuses a forged or expired page token; show the first page then. */
  async function pageOrFirst(folderId: string, pageToken?: string) {
    try {
      return await page(folderId, pageToken);
    } catch (error) {
      if (!pageToken || (error as { status?: number }).status !== 400) throw error;
      return page(folderId);
    }
  }

  /** All pages of a folder that is already known to be inside the root. */
  async function all(folderId: string, keep: (item: Item) => boolean) {
    const entries: Entry[] = [];
    let token: string | undefined;
    do {
      const result = await page(folderId, token);
      entries.push(...result.entries.filter((e) => keep(e.item)));
      token = result.next;
    } while (token);
    return inOrder(unique(entries));
  }

  const ofKind = (folderId: string, kind: Kind) =>
    all(folderId, (item) => item.kind === kind);

  /** Everything that matches, in one go, so that no page comes out empty. */
  async function filtered(folderId: string, { kind, folders }: TypeFilter) {
    const items = await all(folderId, (item) =>
      item.kind === "folder" ? (folders?.has(item.id) ?? true) : item.kind === kind,
    );
    return { items, next: undefined };
  }

  async function getItem(id: string): Promise<Item | null> {
    const found = await resolve(id);
    return found && toItem({ ...found.file, name: found.name });
  }

  return {
    getItem,

    /** A file or folder with the folders above it, from the root down; null if outside. */
    async locate(id: string) {
      const found = await resolve(id);
      return (
        found && {
          item: toItem({ ...found.file, name: found.name }),
          folders: found.chain.map(({ id, name }) => ({ id, name })),
        }
      );
    },

    /** One page of a folder, or with a filter all that matches it. */
    async listFolder(id: string, pageToken?: string, filter?: TypeFilter) {
      const found = await resolve(id);
      if (!found || found.file.mimeType !== FOLDER) return null;
      let listed;
      if (filter) {
        listed = await filtered(found.file.id, filter);
      } else {
        const { entries, next } = await pageOrFirst(found.file.id, pageToken);
        listed = { items: inOrder(unique(entries)), next };
      }
      return {
        folder: { id: found.file.id, name: found.file.name },
        crumbs: found.chain.map(({ id, name }) => ({ id, name })),
        ...listed,
      };
    },

    /**
     * Files of the same kind to go through with this one, itself included: those
     * of the folder `fromId` if it is inside the root and lists the file, also
     * through a shortcut, else those of the file's own folder.
     */
    async siblings(id: string, fromId?: string): Promise<Item[]> {
      const found = await resolve(id);
      const kind = found && kindOf(found.file.mimeType);
      if (!found || !kind || kind === "folder") return [];
      const from = fromId ? await resolve(fromId) : null;
      if (from?.file.mimeType === FOLDER) {
        const items = await ofKind(from.file.id, kind);
        if (items.some((item) => item.id === found.file.id)) return items;
      }
      return ofKind(found.chain.at(-1)!.id, kind);
    },
  };
}
