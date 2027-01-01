import { createHash } from "node:crypto";
import { expect, test, vi } from "vitest";
import { buildCatalog, folderOf, type NamedFile } from "@/lib/drive/catalog";
import { LENDING, scanLent, withLent } from "@/lib/drive/lent";
import { createLibrary, FOLDER, SHORTCUT } from "@/lib/drive/library";
import type { DriveApi, RawFile } from "@/lib/drive/types";

const lending = { shelfId: "shelf", isLent: (id: string) => id === "lent" };
const file = (id: string, mimeType: string, parent?: string, target?: string): RawFile => ({
  id,
  name: `name of ${id}`,
  mimeType,
  parents: parent ? [parent] : undefined,
  shortcutDetails: target ? { targetId: target } : undefined,
});
const own = [
  file("root", FOLDER),
  file("shelf", FOLDER, "root"),
  file("to-lent", SHORTCUT, "shelf", "lent"),
  file("to-other", SHORTCUT, "shelf", "other"),
];
// In the other drive a file tells its folder only when the folder is listed.
const foreign = [
  file("lent", FOLDER, "their-root"),
  file("part", FOLDER, "lent"),
  file("verse", "audio/mpeg", "part"),
  file("other", FOLDER, "their-root"),
  file("secret", "audio/mpeg", "other"),
];
const everything = [...own, ...foreign];
const api: DriveApi = {
  async get(id) {
    const found = everything.find((one) => one.id === id);
    return found ? { ...found, parents: foreign.includes(found) ? undefined : found.parents } : null;
  },
  async list(id) {
    return { files: everything.filter((one) => one.parents?.[0] === id) };
  },
};
const children = async (id: string) => (await api.list(id)).files as NamedFile[];

async function world() {
  const scan = own as NamedFile[];
  const catalog = buildCatalog([...scan, ...(await scanLent(scan, api.get, children, lending))], "root", 1);
  return { catalog, library: createLibrary(withLent(api, async (id) => folderOf(catalog, id), lending), "root") };
}

test("a lent book is in the list, another folder of that drive is not", async () => {
  const { catalog } = await world();
  expect(catalog.folders.map(({ id }) => id).sort()).toEqual(["lent", "part", "shelf"]);
  expect(catalog.files.map(({ id }) => id)).toEqual(["verse"]);
  expect(catalog.folders.find(({ id }) => id === "shelf")?.count.audio).toBe(1);
  expect(catalog.kinds.audio.sort()).toEqual(["lent", "part", "root", "shelf"]);
});

test("the shelf shows the lent folder once and leaves the other shortcut out", async () => {
  const { library } = await world();
  expect((await library.listFolder("shelf"))?.items.map(({ id }) => id)).toEqual(["lent"]);
  expect((await library.listFolder("part"))?.crumbs.map(({ id }) => id)).toEqual(["root", "shelf", "lent"]);
});

test("a recording of a lent book opens, with the folders above it", async () => {
  const { library } = await world();
  expect((await library.locate("verse"))?.folders.map(({ id }) => id)).toEqual(["root", "shelf", "lent", "part"]);
  expect((await library.siblings("verse")).map(({ id }) => id)).toEqual(["verse"]);
});

test("nothing else of that drive opens, by its own id or through the shortcut", async () => {
  const { library } = await world();
  for (const id of ["other", "secret", "to-other"]) {
    expect(await library.getItem(id)).toBeNull();
    expect(await library.listFolder(id)).toBeNull();
  }
});

test("without the list only the lent folder itself is known to be inside", async () => {
  const library = createLibrary(withLent(api, async () => undefined, lending), "root");
  expect(await library.getItem("verse")).toBeNull();
  expect((await library.getItem("lent"))?.kind).toBe("folder");
});

test("a folder no longer lent is left out, any other failure stops the scan", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await scanLent(own as NamedFile[], async () => null, children, lending)).toEqual([]);
  quiet.mockRestore();
  const fail = async () => Promise.reject(new Error("limit"));
  await expect(scanLent(own as NamedFile[], api.get, fail, lending)).rejects.toThrow("limit");
});

test("the real list knows no id but by its sum", () => {
  expect(LENDING.isLent("lent")).toBe(false);
  expect(LENDING.isLent(createHash("sha256").update("lent").digest("hex"))).toBe(false);
});
