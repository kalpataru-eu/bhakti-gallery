import type { Catalog } from "./catalog";

type Video = { id: string; name: string };
export type UpNext = { title: string; videos: Video[] }[];

const NEARBY = 20;

/**
 * What to watch after this video: the rest of its folder, then what came before
 * it there. Alone in its folder, the videos of the nearest folder above that has more.
 */
export function upNext(id: string, inFolder: Video[], catalog: Catalog | null): UpNext {
  const at = inFolder.findIndex((video) => video.id === id);
  const groups = [
    { title: "Следващи", videos: inFolder.slice(at + 1) },
    { title: "Предишни", videos: inFolder.slice(0, Math.max(at, 0)) },
  ].filter(({ videos }) => videos.length);
  if (groups.length || !catalog) return groups;

  const byId = new Map(catalog.folders.map((folder) => [folder.id, folder]));
  const own = byId.get(catalog.files.find((file) => file.id === id)?.folder ?? "");
  for (let above = own && byId.get(own.parent); above; above = byId.get(above.parent)) {
    const isBelow = (folder: string) => {
      for (let one = byId.get(folder); one; one = byId.get(one.parent)) if (one.id === above!.id) return true;
      return false;
    };
    const videos = catalog.files
      .filter((file) => file.kind === "video" && !file.openInDrive && file.id !== id && isBelow(file.folder))
      .slice(0, NEARBY)
      .map(({ id, name }) => ({ id, name }));
    if (videos.length) return [{ title: `Още от „${above.name.trim()}“`, videos }];
  }
  return [];
}
