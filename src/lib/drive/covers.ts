import type { DriveApi } from "./types";

// Shown inside the site's own pages, so nothing that could hold a script.
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export type Cover = { id: string; mimeType: string };

/**
 * The book covers: the only files outside the Public folder that the site
 * hands out. Asked for by name, and only those lying right in `folderId`.
 */
export function createCovers(api: DriveApi, folderId: string) {
  return {
    /** The picture called `name`, whatever its extension; null if there is none. */
    async find(name: string): Promise<Cover | null> {
      const { files } = await api.list(folderId);
      const file = files.find(
        (file) =>
          !file.trashed &&
          file.parents?.includes(folderId) &&
          TYPES.has(file.mimeType) &&
          file.name.replace(/\.[^.]+$/, "") === name,
      );
      return file ? { id: file.id, mimeType: file.mimeType } : null;
    },
  };
}
