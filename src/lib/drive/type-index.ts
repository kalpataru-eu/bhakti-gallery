import type { KV } from "../kv";
import { FOLDER, kindOf, SHORTCUT } from "./library";
import type { MediaKind, RawFile } from "./types";

export type ScanFile = Pick<RawFile, "id" | "mimeType" | "parents" | "shortcutDetails">;

/** For each kind, the folders that hold such a file at any depth. */
export type FolderKinds = Record<MediaKind, string[]>;
export type TypeIndex = FolderKinds & { builtAt: number };

const KEY = "type-index:v1";
const LOCK = "type-index:lock";
const MAX_AGE_MS = 60 * 60 * 1000;
// As long as a build may run (the pages' maxDuration).
const LOCK_SECONDS = 300;

/**
 * Only what sits under the root counts, including what a shortcut leads to.
 * A shortcut passes its target's kinds to the folder it is in.
 */
export function folderKinds(files: ScanFile[], rootId: string): FolderKinds {
  const byId = new Map(files.map((file) => [file.id, file]));
  const inside = new Map<string, boolean>([[rootId, true]]);
  function isInside(id: string): boolean {
    let known = inside.get(id);
    if (known === undefined) {
      inside.set(id, false); // ends a parent cycle
      const parentId = byId.get(id)?.parents?.[0];
      known =
        !!parentId &&
        (parentId === rootId || byId.get(parentId)?.mimeType === FOLDER) &&
        isInside(parentId);
      inside.set(id, known);
    }
    return known;
  }

  /** Which folders show what the folder holds: its parent and its shortcuts'. */
  const holders = new Map<string, string[]>();
  const link = (folderId: string, holderId: string) => {
    const known = holders.get(folderId);
    if (known) known.push(holderId);
    else holders.set(folderId, [holderId]);
  };
  const direct: [folderId: string, kind: MediaKind][] = [];

  for (const file of files) {
    const parentId = file.parents?.[0];
    if (!parentId || file.id === rootId || !isInside(file.id)) continue;
    let target: ScanFile | undefined = file;
    if (file.mimeType === SHORTCUT) {
      const targetId = file.shortcutDetails?.targetId;
      target = targetId && isInside(targetId) ? byId.get(targetId) : undefined;
      // The root has no parent here, but a shortcut may lead back to it.
      if (targetId === rootId) link(rootId, parentId);
    }
    const kind = target && kindOf(target.mimeType);
    if (!target || !kind) continue;
    if (kind === "folder") link(target.id, parentId);
    else direct.push([parentId, kind]);
  }

  const found: Record<MediaKind, Set<string>> = {
    photo: new Set(),
    video: new Set(),
    audio: new Set(),
  };
  // Grows while it is walked; a folder enters it once per kind.
  const queue = direct;
  for (const [folderId, kind] of queue) {
    if (found[kind].has(folderId)) continue;
    found[kind].add(folderId);
    for (const holder of holders.get(folderId) ?? []) queue.push([holder, kind]);
  }
  return { photo: [...found.photo], video: [...found.video], audio: [...found.audio] };
}

export function createTypeIndex(
  kv: KV,
  scan: () => Promise<ScanFile[]>,
  rootId: string,
) {
  const warn = (what: string, error: unknown) =>
    console.error(`Type index ${what} failed`, (error as Error).name);

  return {
    /** The stored index, however old; null if there is none. */
    async read(): Promise<TypeIndex | null> {
      try {
        const stored = await kv.get(KEY);
        return stored === null ? null : (JSON.parse(stored) as TypeIndex);
      } catch (error) {
        warn("read", error);
        return null;
      }
    },

    isStale: (index: TypeIndex | null) =>
      !index || Date.now() - index.builtAt > MAX_AGE_MS,

    /** Scans Drive and stores the result, unless a build is already running. */
    async rebuild(): Promise<void> {
      try {
        if ((await kv.increment(LOCK, LOCK_SECONDS)) !== 1) return;
        // Dated from the start of the scan: that is how old its data is.
        const builtAt = Date.now();
        const index: TypeIndex = { builtAt, ...folderKinds(await scan(), rootId) };
        await kv.set(KEY, JSON.stringify(index));
        // After a failure the lock stays, so that retries are spaced out.
        await kv.delete(LOCK);
      } catch (error) {
        warn("build", error);
      }
    },
  };
}
