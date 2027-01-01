import type { Catalog, CatalogFile, CatalogFolder } from "./catalog";
import { fileTitle } from "./types";

/** The folder under the root that holds the books. */
const SHELF = /^книги$/i;
// Folders that are a piece of a book, not a book: "Песен 3", "Година 7", "ВЕ-11-…", "5-Лъв (23.07.-23.08)".
const PART = /(?:песен|част|глава|том|раздел|стих|година|проповеди)[\s-]*\d|(?:ади|мадхя|антя)[\s-]*лила|^\p{Lu}{1,3}-\d|^\d+-\p{L}+ \(\d\d\.\d\d\.-\d\d\.\d\d\.?\)/iu;
const collator = new Intl.Collator("bg", { numeric: true });

export type Book = { folder: CatalogFolder; title: string };
export type Chapter = {
  id: string;
  /** "Глава 3" or "Песен 1", where the folder's name has it. */
  label?: string;
  title: string;
  number?: number;
  count: number;
  /** Where to start listening; none if the piece is itself in pieces. */
  first?: string;
};

type Tree = { byId: Map<string, CatalogFolder>; kids: Map<string, CatalogFolder[]>; own: Map<string, CatalogFile[]> };
const trees = new WeakMap<Catalog, Tree>();

function treeOf(catalog: Catalog): Tree {
  let tree = trees.get(catalog);
  if (tree) return tree;
  tree = { byId: new Map(), kids: new Map(), own: new Map() };
  const add = <T>(map: Map<string, T[]>, key: string, value: T) => {
    const known = map.get(key);
    if (known) known.push(value);
    else map.set(key, [value]);
  };
  for (const folder of catalog.folders) {
    tree.byId.set(folder.id, folder);
    if (folder.count.audio) add(tree.kids, folder.parent, folder);
  }
  for (const file of catalog.files) {
    if (file.kind === "audio" && !file.openInDrive) add(tree.own, file.folder, file);
  }
  for (const files of tree.own.values()) files.sort((a, b) => collator.compare(a.name, b.name));
  trees.set(catalog, tree);
  return tree;
}

/** A folder's name without its order number, its quotes and the word "audio". */
export function bookTitle(name: string): string {
  const title = name
    .replace(/^\s*\d+\s*-\s*/, "")
    .replace(/[("\s]*(?:аудио|audio)[)\s]*$/iu, "")
    .replace(/["„“”]/g, "")
    .trim();
  return title && title[0].toLocaleUpperCase("bg") + title.slice(1);
}

/**
 * Every audio book: the highest folder whose own files or numbered pieces are
 * its text. A stray file does not make one book of a shelf of them.
 */
export function listBooks(catalog: Catalog): Book[] {
  const { byId, kids, own } = treeOf(catalog);
  const books: Book[] = [];
  const walk = (folder: CatalogFolder) => {
    const inside = kids.get(folder.id) ?? [];
    const pieces = inside.filter(({ name }) => PART.test(name)).length;
    if ((own.get(folder.id)?.length ?? 0) > inside.length - pieces || (inside.length && pieces * 2 >= inside.length)) {
      const title = bookTitle(folder.name) || bookTitle(byId.get(folder.parent)?.name ?? "");
      books.push({ folder, title: title || folder.name });
    } else inside.forEach(walk);
  };
  for (const folder of catalog.folders) {
    if (SHELF.test(folder.name.trim()) && !byId.has(folder.parent)) walk(folder);
  }
  // The largest work first.
  return books.sort((a, b) => b.folder.count.audio - a.folder.count.audio);
}

/** What the files "ШБ 1.2.3 Name of the chapter.mp3" call their chapter. */
export function chapterName(files: { name: string }[]): string | undefined {
  const votes = new Map<string, number>();
  for (const { name } of files) {
    const text = /^[.\s]*\p{L}*\s*\d+(?:[.-]\d+)+\s+(.+)$/u.exec(fileTitle(name))?.[1].trim();
    if (text && !/^\.?описание/i.test(text)) votes.set(text, (votes.get(text) ?? 0) + 1);
  }
  const best = [...votes].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] * 2 >= files.length ? best[0] : undefined;
}

/** The pieces of a book, or of one of its pieces. */
export function chaptersOf(catalog: Catalog, id: string): Chapter[] {
  const { byId, kids, own } = treeOf(catalog);
  return (kids.get(id) ?? []).map((folder) => {
    const files = own.get(folder.id) ?? [];
    const found = [...folder.name.matchAll(/(песен|част|глава|том|раздел)[\s-]*(\d+)/giu)].at(-1);
    const label = found && `${found[1][0].toLocaleUpperCase("bg")}${found[1].slice(1).toLowerCase()} ${found[2]}`;
    const whole = bookTitle(byId.get(id)?.name ?? "") || bookTitle(byId.get(byId.get(id)?.parent ?? "")?.name ?? "");
    const plain = folder.name.startsWith(whole) ? folder.name.slice(whole.length).replace(/^[\s-]+/, "") : folder.name;
    return {
      id: folder.id,
      label,
      number: found && Number(found[2]),
      title: chapterName(files) ?? (label ? "" : bookTitle(plain) || folder.name),
      count: folder.count.audio,
      first: kids.has(folder.id) ? undefined : files[0]?.id,
    };
  });
}

export function tracksOf(catalog: Catalog, id: string): CatalogFile[] {
  return treeOf(catalog).own.get(id) ?? [];
}

/** The book a folder belongs to, and the folders from it down to that one. */
export function bookOf(catalog: Catalog, id: string): { book: Book; path: CatalogFolder[] } | null {
  const { byId } = treeOf(catalog);
  const books = new Map(listBooks(catalog).map((book) => [book.folder.id, book]));
  const path: CatalogFolder[] = [];
  for (let at = byId.get(id); at; at = byId.get(at.parent)) {
    const book = books.get(at.id);
    if (book) return { book, path };
    path.unshift(at);
  }
  return null;
}
