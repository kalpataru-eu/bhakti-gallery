import { expect, it } from "vitest";
import { buildCatalog, latest, search, yearOf, type NamedFile } from "@/lib/drive/catalog";
import { fileTitle } from "@/lib/drive/types";

const FOLDER = "application/vnd.google-apps.folder";
const file = (id: string, parent: string, mimeType: string, name = id): NamedFile => ({
  id,
  name,
  mimeType,
  parents: [parent],
});
const scan = [
  file("root", "top", FOLDER, "Public"),
  file("secret", "top", FOLDER, "Private"),
  file("hidden", "secret", "video/mp4", "Киртан тайно.mp4"),
  file("mela", "root", FOLDER, "Мела"),
  file("m21", "mela", FOLDER, "2021-08 Mela"),
  file("vid", "m21", "video/mp4", "Киртан.mp4"),
  file("pic", "m21", "image/jpeg", "IMG_1.jpg"),
  file("talks", "root", FOLDER, "Лекции"),
  file("aud", "talks", "audio/mpeg", "НП 2023.04.02 Рама.mp3"),
  file("doc", "talks", "application/pdf", "x.pdf"),
];
const catalog = buildCatalog(scan, "root", 1);
const ids = (q: Parameters<typeof search>[1]) => search(catalog, q).files.map((f) => f.id);

it("holds only media below the root", () => {
  expect(catalog.files.map((f) => f.id)).toEqual(["aud", "vid", "pic"]);
  expect(catalog.folders.map((f) => f.id)).not.toContain("secret");
  expect(ids({ words: "тайно" })).toEqual([]);
});

it("survives folders that contain each other", () => {
  const loop = [file("a", "root", FOLDER), file("root", "a", FOLDER)];
  expect(buildCatalog(loop, "root", 1).folders).toHaveLength(1);
});

it("counts at any depth and prefers a photo for the cover", () => {
  const mela = catalog.folders.find((f) => f.id === "mela");
  expect(mela?.count).toEqual({ photo: 1, video: 1, audio: 0 });
  expect(mela?.cover).toEqual({ id: "pic", kind: "photo" });
});

it("finds by name, folder, type, theme and year", () => {
  expect(ids({ words: "КИРТАН" })).toEqual(["vid"]);
  expect(ids({ words: "mela 2021" })).toEqual(["vid", "pic"]);
  expect(ids({ words: "", kind: "audio" })).toEqual(["aud"]);
  expect(ids({ words: "", theme: "mela", year: 2021, kind: "photo" })).toEqual(["pic"]);
  expect(ids({ words: "", year: 2020 })).toEqual([]);
});

it("reads the year from a name", () => {
  expect(yearOf("ГК 2019.09.30 БГ 18.66", 2026)).toBe(2019);
  expect(yearOf("mantra 20200208_190634", 2026)).toBe(2020);
  expect(yearOf("video1293028527", 2026)).toBeUndefined();
  expect(yearOf("2108", 2026)).toBeUndefined();
});

it("drops media extensions from a title", () => {
  expect(fileTitle("Лекция 18.66.m4a.mp4")).toBe("Лекция 18.66");
  expect(fileTitle(".mp3")).toBe(".mp3");
});

it("lists what was added last, without repeating a talk or a day's photos", () => {
  const at = (createdTime: string, file: NamedFile) => ({ ...file, createdTime });
  const dated = buildCatalog(
    [
      file("talks", "root", FOLDER, "Лекции"),
      file("books", "root", FOLDER, "Книги"),
      file("secret", "top", FOLDER, "Private"),
      at("2026-12-20T10:00:00Z", file("v", "talks", "video/mp4", "НП 1.mp4")),
      at("2026-12-20T11:00:00Z", file("a", "talks", "audio/mp4", "НП 1.m4a")),
      at("2026-12-22T10:00:00Z", file("only", "talks", "audio/mpeg", "НП 2.mp3")),
      at("2026-12-21T10:00:00Z", file("p1", "talks", "image/jpeg")),
      at("2026-12-21T11:00:00Z", file("p2", "talks", "image/jpeg")),
      at("2026-12-24T10:00:00Z", file("verse", "books", "audio/mpeg", "1.mp3")),
      at("2026-12-25T10:00:00Z", file("hidden", "secret", "video/mp4")),
      file("undated", "talks", "video/mp4"),
    ],
    "root",
    1,
  );
  expect(latest(dated, 9).map(({ file: { id }, photos }) => [id, photos])).toEqual([
    ["only", undefined],
    ["p2", 2],
    ["v", undefined],
  ]);
  expect(latest(dated, 1)).toHaveLength(1);
});
