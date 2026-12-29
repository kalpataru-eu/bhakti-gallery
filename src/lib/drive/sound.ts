import type { Catalog, CatalogFile } from "./catalog";
import { labelOf } from "./label";
import { fileTitle } from "./types";
import { plain } from "./words";

// Letters that look the same in both alphabets, as in "08 AM" typed either way.
const TWINS = new Map([..."авекмнорстху"].map((letter, at) => [letter, "abekmhopctxy"[at]]));

/** A name without what tells the video from the recording: "M1 BG video.mp4", "M1 BG audio.m4a". */
const same = (name: string) =>
  plain(fileTitle(name))
    .replace(/video|audio|видео|аудио/gu, "")
    .replace(/[^\p{L}\d]/gu, "")
    .replace(/./gu, (letter) => TWINS.get(letter) ?? letter);

// Fifteen thousand names: read once for each list.
const known = new WeakMap<Catalog, Map<string, CatalogFile[]>>();

function soundsOf(catalog: Catalog) {
  let sounds = known.get(catalog);
  if (!sounds) {
    sounds = new Map();
    for (const file of catalog.files) {
      if (file.kind !== "audio" || file.openInDrive) continue;
      const key = same(file.name);
      const others = sounds.get(key);
      if (others) others.push(file);
      else sounds.set(key, [file]);
    }
    known.set(catalog, sounds);
  }
  return sounds;
}

/**
 * The recording of the same talk as this video. In another folder only a name
 * with a day in it will do, and only one: there are many called "part 1".
 */
export function soundOf(id: string, name: string, catalog: Catalog | null): CatalogFile | undefined {
  const key = same(name);
  if (!catalog || !key) return undefined;
  const folder = catalog.files.find((file) => file.id === id)?.folder;
  const found = soundsOf(catalog).get(key) ?? [];
  const beside = found.find((file) => file.folder === folder);
  return beside ?? (found.length === 1 && labelOf(name).date ? found[0] : undefined);
}
