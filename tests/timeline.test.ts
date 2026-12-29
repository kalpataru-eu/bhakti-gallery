import { expect, it } from "vitest";
import type { Catalog, CatalogFile } from "@/lib/drive/catalog";
import { takenAt, timeline } from "@/lib/drive/timeline";

const folder = (id: string, name: string, parent = "root") => ({ id, name, parent });
const catalog = { folders: [folder("mela", "2021-08 Mela"), folder("niki", "Niki", "mela"), folder("old", "2020")] } as unknown as Catalog;
const photo = (id: string, at: string, year?: number, taken?: string) => ({ id, name: id, kind: "photo", folder: at, year, taken }) as CatalogFile;
const shape = (photos: CatalogFile[]) =>
  timeline(catalog, photos).map(({ year, months }) => [year, ...months.map(({ month, photos }) => [month, ...photos.map(({ id }) => id)])]);

it("puts the newest first, by year and month", () => {
  expect(
    shape([
      photo("a", "x", 2021, "2021-05-01 10:00:00"),
      photo("b", "x", 2026, "2026-01-02 10:00:00"),
      photo("c", "x", 2021, "2021-05-03 10:00:00"),
      photo("d", "x", 2021, "2021-07-03 10:00:00"),
    ]),
  ).toEqual([[2026, [1, "b"]], [2021, [7, "d"], [5, "c", "a"]]]);
});

it("places those without a day by their folder, then by its name", () => {
  expect(shape([photo("a", "niki", 2021, "2021-09-01 10:00:00"), photo("b", "niki", 2021)])).toEqual([[2021, [9, "a", "b"]]]);
  expect(shape([photo("b", "niki", 2021)])).toEqual([[2021, [8, "b"]]]);
  expect(shape([photo("c", "none"), photo("b", "old", 2020)])).toEqual([[2020, [undefined, "b"]], [undefined, [undefined, "c"]]]);
});

it("does not believe a clock that was never set", () => {
  expect(takenAt("2021:08:17 17:07:55", 2026)).toBe("2021-08-17 17:07:55");
  for (const bad of ["1980:01:01 00:00:00", "2031:01:01 00:00:00", "0000:00:00 00:00:00", "", null]) expect(takenAt(bad, 2026)).toBeUndefined();
});
