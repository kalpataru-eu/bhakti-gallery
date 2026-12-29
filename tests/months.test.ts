import { expect, it } from "vitest";
import type { Catalog, CatalogFile } from "@/lib/drive/catalog";
import { monthsByName } from "@/lib/drive/months";

it("puts files under the month in their names, those of no known day last", () => {
  const folders = ["a", "b", "c"].map((id) => ({ id, name: id, parent: "root" }));
  const file = (name: string, folder: string, year?: number) => ({ id: name, name, folder, year, kind: "audio" });
  const files = [
    file("BKTM 2025.08.12 AM10.mp3", "a", 2025),
    file("НП 2026.01.04.m4a", "a", 2026),
    file("Песен.mp3", "c"),
    file("BKTM 2025.08.13 AM10.mp3", "a", 2025),
    file("ГК 2015 БГ 2.12.MP3", "b", 2015),
  ] as CatalogFile[];
  const months = monthsByName({ folders } as unknown as Catalog, files);
  expect(months.map(({ label, year, files }) => [label, year, files.map(({ name }) => name)])).toEqual([
    ["Януари 2026", "2026", ["НП 2026.01.04.m4a"]],
    ["Август 2025", "2025", ["BKTM 2025.08.13 AM10.mp3", "BKTM 2025.08.12 AM10.mp3"]],
    ["2015, без записан месец", "2015", ["ГК 2015 БГ 2.12.MP3"]],
    ["Без дата", "?", ["Песен.mp3"]],
  ]);
});
