import { expect, it } from "vitest";
import { buildCatalog, type NamedFile } from "@/lib/drive/catalog";
import { upNext } from "@/lib/drive/up-next";

const FOLDER = "application/vnd.google-apps.folder";
const file = (id: string, parent: string, mimeType = "video/mp4"): NamedFile => ({ id, name: id, mimeType, parents: [parent] });
const video = (id: string) => ({ id, name: id });
const ids = (groups: ReturnType<typeof upNext>) => groups.map(({ title, videos }) => [title, videos.map(({ id }) => id).sort()]);

it("goes on through the folder, then offers what came before", () => {
  const all = ["a", "b", "c", "d"].map(video);
  expect(ids(upNext("b", all, null))).toEqual([
    ["Следващи", ["c", "d"]],
    ["Предишни", ["a"]],
  ]);
  expect(ids(upNext("d", all, null))).toEqual([["Предишни", ["a", "b", "c"]]]);
});

it("looks in the folders above for a video that is alone in its own", () => {
  const catalog = buildCatalog(
    [
      file("theme", "root", FOLDER),
      file("year", "theme", FOLDER),
      file("day", "year", FOLDER),
      file("talk", "day"),
      file("song", "year", "audio/mpeg"),
      file("other", "theme", FOLDER),
      file("near", "other"),
      file("far", "root"),
      file("lone", "root", FOLDER),
      file("only", "lone"),
    ],
    "root",
    1,
  );
  expect(ids(upNext("talk", [video("talk")], catalog))).toEqual([["Още от „theme“", ["near"]]]);
  expect(upNext("only", [video("only")], catalog)).toEqual([]);
  expect(upNext("talk", [video("talk")], null)).toEqual([]);
});
