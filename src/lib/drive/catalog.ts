import { genresOf, type Genre } from "./genre";
import { FOLDER, kindOf, OPEN_IN_DRIVE } from "./library";
import { folderKinds, type FolderKinds, type ScanFile } from "./type-index";
import { takenAt } from "./timeline";
import { fileTitle, type MediaKind } from "./types";
import { createVocabulary, plain, splitWords } from "./words";

export type NamedFile = ScanFile & { name: string; createdTime?: string | null; imageMediaMetadata?: { time?: string | null; width?: number | null; height?: number | null; rotation?: number | null } | null };

export type CatalogFolder = {
  id: string;
  name: string;
  parent: string;
  /** Files at any depth, shortcuts left out. */
  count: Record<MediaKind, number>;
  cover?: { id: string; kind: "photo" | "video" };
};

export type CatalogFile = {
  id: string;
  name: string;
  kind: MediaKind;
  folder: string;
  /** The folder right under the root it is in: its theme. */
  theme?: string;
  year?: number;
  /** When a photo was taken, "2021-08-17 17:07:55", if the camera noted it. */
  taken?: string;
  /** Width to height of a photo as it is seen; not in lists made before it was noted. */
  ratio?: number;
  /** When it was put on Drive. */
  added?: string;
  openInDrive?: boolean;
};

export type Catalog = {
  builtAt: number;
  folders: CatalogFolder[];
  files: CatalogFile[];
  kinds: FolderKinds;
};

const collator = new Intl.Collator("bg", { numeric: true });

/** The year a name speaks of: "2019", "05.05.2017" or "20200208_1906". */
export function yearOf(name: string, now = new Date().getFullYear()): number | undefined {
  const found =
    /(?<!\d)((?:19|20)\d\d)(?!\d)/.exec(name) ??
    /(?<!\d)((?:19|20)\d\d)(?:0[1-9]|1[0-2])(?:[0-2]\d|3[01])(?!\d)/.exec(name);
  const year = found ? Number(found[1]) : 0;
  return year >= 1970 && year <= now ? year : undefined;
}

/** Drive gives the sides as the camera held them, and the turn apart. */
export function ratioOf(media: NamedFile["imageMediaMetadata"]): number | undefined {
  const { width, height, rotation } = media ?? {};
  if (!width || !height) return undefined;
  return Math.round(((rotation ?? 0) % 2 ? height / width : width / height) * 100) / 100 || undefined;
}

/** Everything below the root, walked down from it: nothing outside gets in. */
export function buildCatalog(scan: NamedFile[], rootId: string, builtAt: number): Catalog {
  const children = new Map<string, NamedFile[]>();
  for (const file of scan) {
    const parent = file.parents?.[0];
    if (!parent) continue;
    const known = children.get(parent);
    if (known) known.push(file);
    else children.set(parent, [file]);
  }

  type Walk = { id: string; theme?: string; year?: number };
  const folders: CatalogFolder[] = [];
  const files: CatalogFile[] = [];
  const own = new Map<string, CatalogFile[]>();
  const seen = new Set([rootId]);
  const queue: Walk[] = [{ id: rootId }];
  for (const at of queue) {
    for (const file of children.get(at.id) ?? []) {
      const kind = kindOf(file.mimeType);
      if (!kind || seen.has(file.id)) continue;
      seen.add(file.id);
      const year = yearOf(file.name) ?? at.year;
      if (file.mimeType === FOLDER) {
        folders.push({
          id: file.id,
          name: file.name,
          parent: at.id,
          count: { photo: 0, video: 0, audio: 0 },
        });
        queue.push({ id: file.id, theme: at.theme ?? file.id, year });
      } else if (kind !== "folder") {
        const entry: CatalogFile = { id: file.id, name: file.name, kind, folder: at.id, theme: at.theme, year };
        const taken = kind === "photo" && takenAt(file.imageMediaMetadata?.time);
        if (taken) entry.taken = taken;
        const ratio = kind === "photo" && ratioOf(file.imageMediaMetadata);
        if (ratio) entry.ratio = ratio;
        if (file.createdTime) entry.added = file.createdTime;
        if (OPEN_IN_DRIVE.has(file.mimeType)) entry.openInDrive = true;
        files.push(entry);
      }
    }
  }

  // Newest first, undated last.
  files.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || collator.compare(a.name, b.name));
  for (const file of files) {
    const known = own.get(file.folder);
    if (known) known.push(file);
    else own.set(file.folder, [file]);
  }

  // Deepest first, so that a folder's children are done before it.
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  for (const folder of [...folders].reverse()) {
    const mine = own.get(folder.id) ?? [];
    for (const { kind } of mine) folder.count[kind]++;
    const photo = mine.find((file) => file.kind === "photo" && !file.openInDrive);
    const video = mine.find((file) => file.kind === "video" && !file.openInDrive);
    if (photo) folder.cover = { id: photo.id, kind: "photo" };
    else if (video && folder.cover?.kind !== "photo") folder.cover = { id: video.id, kind: "video" };
    const parent = byId.get(folder.parent);
    if (!parent) continue;
    for (const kind of ["photo", "video", "audio"] as const) parent.count[kind] += folder.count[kind];
    if (folder.cover && (!parent.cover || (parent.cover.kind === "video" && folder.cover.kind === "photo"))) {
      parent.cover = folder.cover;
    }
  }
  folders.sort((a, b) => collator.compare(a.name.trim(), b.name.trim()));
  return { builtAt, folders, files, kinds: folderKinds(scan, rootId) };
}

// Worked out once for each list of names.
const parents = new WeakMap<Catalog, Map<string, string>>();

/** The folder that a file or folder of the archive is in. */
export function folderOf(catalog: Catalog, id: string): string | undefined {
  let known = parents.get(catalog);
  if (!known) {
    known = new Map(catalog.folders.map((folder) => [folder.id, folder.parent]));
    for (const file of catalog.files) known.set(file.id, file.folder);
    parents.set(catalog, known);
  }
  return known.get(id);
}

export type Query = { words: string; kind?: MediaKind; theme?: string; year?: number; genre?: Genre };

// Worked out once for each list of names.
const genreCache = new WeakMap<Catalog, Map<string, Genre[]>>();

/** The groups of each audio and video file; photos have none. */
function genres(catalog: Catalog): Map<string, Genre[]> {
  let known = genreCache.get(catalog);
  if (known) return known;
  known = new Map();
  const byId = new Map(catalog.folders.map((folder) => [folder.id, folder]));
  const paths = new Map<string, string>();
  const pathOf = (id: string): string => {
    const folder = byId.get(id);
    if (!folder) return "";
    let path = paths.get(id);
    if (path === undefined) {
      path = `${pathOf(folder.parent)} / ${folder.name}`.replace(/^ \/ /, "");
      paths.set(id, path);
    }
    return path;
  };
  for (const file of catalog.files) {
    if (file.kind === "photo") continue;
    const found = genresOf(file.name, pathOf(file.folder));
    // Audio is not divided by festival, so one known only by that is among the others.
    if (file.kind === "audio" && found.join() === "festival") found.push("other");
    known.set(file.id, found);
  }
  genreCache.set(catalog, known);
  return known;
}

// Worked out once for each list of names, as the groups are.
const vocabularies = new WeakMap<Catalog, ReturnType<typeof createVocabulary>>();

function vocabulary(catalog: Catalog) {
  let known = vocabularies.get(catalog);
  if (!known) {
    known = createVocabulary([...catalog.folders, ...catalog.files].map(({ name }) => name));
    vocabularies.set(catalog, known);
  }
  return known;
}

/** Every word, in any of its forms, must be in the file's name or in the name of a folder above it. */
export function search(catalog: Catalog, { words, kind, theme, year, genre }: Query) {
  const groups = genres(catalog);
  const typed = splitWords(words);
  const wanted = typed.length ? typed.map(vocabulary(catalog)) : [];
  const byId = new Map(catalog.folders.map((folder) => [folder.id, folder]));
  // For each folder, which of the words are in its name or above it.
  const above = new Map<string, boolean[]>();
  const heldBy = (id: string): boolean[] => {
    const folder = byId.get(id);
    if (!folder) return wanted.map(() => false);
    let held = above.get(id);
    if (!held) {
      const higher = heldBy(folder.parent);
      held = wanted.map(({ matches }, i) => higher[i] || matches(folder.name));
      above.set(id, held);
    }
    return held;
  };
  const found = catalog.files.filter((file) => {
    if (!wanted.length) return true;
    const held = heldBy(file.folder);
    return wanted.every(({ matches }, i) => held[i] || matches(file.name));
  });

  // Each list of choices counts what choosing it would show.
  const kinds: Record<MediaKind, number> = { photo: 0, video: 0, audio: 0 };
  const themes = new Map<string, number>();
  const years = new Map<number, number>();
  const genreCounts: Record<Genre, number> = { lecture: 0, kirtan: 0, festival: 0, book: 0, other: 0 };
  const files: CatalogFile[] = [];
  for (const file of found) {
    const k = !kind || file.kind === kind;
    const t = !theme || file.theme === theme;
    const y = !year || file.year === year;
    const mine = groups.get(file.id) ?? [];
    // Thousands of verses would bury the rest: books show only when asked for.
    if (genre !== "book" && mine.includes("book")) {
      if (k && t && y) genreCounts.book++;
      continue;
    }
    const g = !genre || mine.includes(genre);
    if (t && y && g) kinds[file.kind]++;
    if (k && t && y) for (const one of mine) genreCounts[one]++;
    if (k && y && g && file.theme) themes.set(file.theme, (themes.get(file.theme) ?? 0) + 1);
    if (k && t && g && file.year) years.set(file.year, (years.get(file.year) ?? 0) + 1);
    if (k && t && y && g) files.push(file);
  }
  return {
    files,
    folders: wanted.length ? catalog.folders.filter((folder) => wanted.every(({ matches }) => matches(folder.name))) : [],
    kinds,
    themes,
    genres: genreCounts,
    years: [...years].sort(([a], [b]) => b - a),
    /** Words that are nowhere, each with the one that was looked for in its place. */
    instead: wanted.flatMap(({ instead }, i) => (instead ? [[typed[i], instead] as const] : [])),
  };
}

/** `photos`: how many were added to that folder that day, `file` being one of them. */
export type Latest = { file: CatalogFile; added: string; photos?: number };

/**
 * What was put in the archive last, newest first. A day's photos of one folder
 * are one entry, a talk kept as both video and audio is shown as the video, and
 * the verses of the books are left out.
 */
export function latest(catalog: Catalog, limit: number): Latest[] {
  const groups = genres(catalog);
  const title = (file: CatalogFile) => `${file.folder} ${plain(fileTitle(file.name))}`;
  const videos = new Set(catalog.files.filter((file) => file.kind === "video").map(title));
  const albums = new Map<string, Latest>();
  const found: Latest[] = [];
  const dated = catalog.files.filter((file) => file.added);
  for (const file of dated.sort((a, b) => b.added!.localeCompare(a.added!))) {
    const added = file.added!;
    if (file.kind === "photo") {
      const key = `${file.folder} ${added.slice(0, 10)}`;
      const album = albums.get(key);
      if (album) {
        album.photos!++;
        continue;
      }
      const entry = { file, added, photos: 1 };
      albums.set(key, entry);
      found.push(entry);
    } else if (!groups.get(file.id)?.includes("book") && !(file.kind === "audio" && videos.has(title(file)))) {
      found.push({ file, added });
    }
  }
  return found.slice(0, limit);
}
