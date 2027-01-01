import { expect, it } from "vitest";
import { bookOf, bookTitle, chapterName, chaptersOf, listBooks } from "@/lib/drive/books";
import { buildCatalog, search, type NamedFile } from "@/lib/drive/catalog";

const dir = (id: string, parent: string, name: string): NamedFile => ({
  id, name, parents: [parent], mimeType: "application/vnd.google-apps.folder",
});
const mp3 = (id: string, parent: string, name: string): NamedFile => ({ id, name, parents: [parent], mimeType: "audio/mpeg" });
const catalog = buildCatalog(
  [
    dir("shelf", "root", "Книги"),
    dir("gita", "shelf", "Бхагавад Гита"),
    dir("asitis", "gita", '"Бхагавад Гита такава, каквото е" аудио'),
    mp3("g2", "asitis", "БГ 10.mp3"),
    mp3("g1", "asitis", "БГ 2.mp3"),
    dir("sb", "shelf", "Шримад Бхагаватам"),
    dir("audio", "sb", "Audio"),
    dir("s0", "audio", "Шримад Бхагаватам - За книгата"),
    mp3("i", "s0", "ШБ-1.mp3"),
    dir("s10", "audio", "Шримад Бхагаватам Песен 10"),
    dir("s1", "audio", "Шримад Бхагаватам Песен 1"),
    dir("c1", "s1", "ШБ-Песен-1-Глава-1"),
    mp3("v1", "c1", "ШБ 1.1.1 Въпросите на мъдреците.mp3"),
    mp3("v0", "c1", ".ШБ 1.1 Описание.mp3"),
    mp3("v2", "c1", "ШБ 1.1.2-3 Въпросите на мъдреците.mp3"),
    dir("c10", "s10", "ШБ-Песен-10-Глава-1"),
    mp3("w", "c10", "ШБ 10.1.1 Появяването.mp3"),
    dir("talks", "root", "Лекции"),
    mp3("t", "talks", "НП въпросите.mp3"),
  ],
  "root",
  1,
);

it("finds whole books, not their pieces", () => {
  expect(listBooks(catalog).map((book) => book.title).sort()).toEqual([
    "Бхагавад Гита такава, каквото е",
    "Шримад Бхагаватам",
  ]);
});

it("lists the pieces in order, with the chapter's name and where it starts", () => {
  expect(chaptersOf(catalog, "audio").map((piece) => piece.label ?? piece.title)).toEqual([
    "За книгата", "Песен 1", "Песен 10",
  ]);
  expect(chaptersOf(catalog, "s1")).toEqual([
    { id: "c1", label: "Глава 1", number: 1, title: "Въпросите на мъдреците", count: 3, first: "v0" },
  ]);
});

it("knows a folder's book, and that a talk is in none", () => {
  expect(bookOf(catalog, "c1")?.path.map((folder) => folder.id)).toEqual(["s1", "c1"]);
  expect(bookOf(catalog, "talks")).toBeNull();
  expect(bookOf(catalog, "missing")).toBeNull();
});

it("keeps verses out of a list until books are asked for", () => {
  const found = search(catalog, { words: "въпросите" });
  expect(found.files.map((file) => file.id)).toEqual(["t"]);
  expect(found.genres.book).toBe(2);
  expect(search(catalog, { words: "въпросите", genre: "book" }).files).toHaveLength(2);
});

it("puts festival-only audio among the others, and leaves video there", () => {
  const named = (id: string, mimeType: string) => ({ id, name: "Джанмащами", parents: ["root"], mimeType });
  const feast = buildCatalog([named("a", "audio/mpeg"), named("v", "video/mp4")], "root", 1);
  expect(search(feast, { words: "", genre: "other" }).files.map((file) => file.id)).toEqual(["a"]);
  expect(search(feast, { words: "", genre: "festival" }).files).toHaveLength(2);
});

it("cleans titles", () => {
  expect(bookTitle("0-Рамаяна")).toBe("Рамаяна");
  expect(bookTitle("Скритото съкровище (аудио)")).toBe("Скритото съкровище");
  expect(chapterName([{ name: "a.mp3" }])).toBeUndefined();
});

it("years and signs are pieces of a book; a stray file does not join the books of a shelf", () => {
  const folder = (id: string, name: string, parent: string): NamedFile => ({ id, name, mimeType: "application/vnd.google-apps.folder", parents: [parent] });
  const audio = (id: string, parent: string): NamedFile => ({ id, name: `${id}.mp3`, mimeType: "audio/mpeg", parents: [parent] });
  const shelf = buildCatalog(
    [
      folder("books", "Книги", "root"),
      folder("sh", "7-Шаранагати", "books"),
      folder("sh1", "Година 1", "sh"),
      audio("a", "sh1"),
      folder("bk", "Черната книга (студио)", "books"),
      folder("lion", "5-Лъв (23.07.-23.08)", "bk"),
      audio("b", "lion"),
      folder("author", "7-Шридхара Махарадж", "books"),
      audio("stray", "author"),
      folder("one", "1-Златния Аватар (аудио)", "author"),
      audio("c", "one"),
      folder("two", "14-Сборник статии", "author"),
      audio("d", "two"),
    ],
    "root",
    1,
  );
  expect(listBooks(shelf).map(({ title }) => title).sort()).toEqual(["Златния Аватар", "Сборник статии", "Черната книга (студио)", "Шаранагати"]);
});
