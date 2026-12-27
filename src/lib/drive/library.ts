import { isDriveId, type DriveApi, type Item, type Kind, type RawFile } from "./types";

const FOLDER = "application/vnd.google-apps.folder";
const SHORTCUT = "application/vnd.google-apps.shortcut";
const MAX_DEPTH = 50;

// Image types Drive makes no thumbnail for.
const HIDDEN = new Set([
  "image/x-coreldraw",
  "image/x-photoshop",
  "image/x-corelphotopaint",
]);
// Formats the browser cannot play.
const OPEN_IN_DRIVE = new Set([
  "audio/x-ms-wma",
  "video/x-ms-wma",
  "audio/x-pn-realaudio",
  "audio/vnd.rn-realaudio",
  "audio/x-realaudio",
  "application/vnd.rn-realmedia",
]);

const collator = new Intl.Collator("bg", { numeric: true });

function kindOf(mimeType: string): Kind | null {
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
    const items = await Promise.all(
      files.map(async (file) => {
        // A page token is opaque: trust only what really sits in this folder.
        if (file.trashed || !file.parents?.includes(folderId)) return null;
        if (file.mimeType !== SHORTCUT) return toItem(file);
        const target = await follow(file);
        return target && toItem({ ...target.file, name: file.name });
      }),
    );
    return { items: items.filter((item) => item !== null), next: nextPageToken };
  }

  async function getItem(id: string): Promise<Item | null> {
    const found = await resolve(id);
    return found && toItem({ ...found.file, name: found.name });
  }

  return {
    getItem,

    async listFolder(id: string, pageToken?: string) {
      const found = await resolve(id);
      if (!found || found.file.mimeType !== FOLDER) return null;
      const { items, next } = await page(found.file.id, pageToken);
      return {
        folder: { id: found.file.id, name: found.file.name },
        crumbs: found.chain.map(({ id, name }) => ({ id, name })),
        items: inOrder(items),
        next,
      };
    },

    /** Files of the same kind in the file's own folder, the file included. */
    async siblings(id: string): Promise<Item[]> {
      const found = await resolve(id);
      const kind = found && kindOf(found.file.mimeType);
      if (!found || !kind || kind === "folder") return [];
      const folder = found.chain.at(-1)!;
      const items: Item[] = [];
      let token: string | undefined;
      do {
        const result = await page(folder.id, token);
        items.push(...result.items.filter((item) => item.kind === kind));
        token = result.next;
      } while (token);
      return inOrder(items);
    },
  };
}
