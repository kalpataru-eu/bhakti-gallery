import { beforeEach, expect, it, vi } from "vitest";
import { addFiles, change, choices, create } from "@/app/(gallery)/mine/actions";
import CollectionPage from "@/app/(gallery)/mine/[id]/page";
import MinePage from "@/app/(gallery)/mine/page";
import { createCollections, present } from "@/lib/collections";
import type { Catalog, CatalogFile } from "@/lib/drive/catalog";

const world = vi.hoisted(() => ({ member: true, query: vi.fn(), catalog: null as unknown }));
vi.mock("@/lib/member", () => ({
  requireMember: async () => {
    if (!world.member) throw new Error("redirected");
    return { email: "Me@example.org" };
  },
}));
vi.mock("@/lib/db", () => ({ query: world.query }));
vi.mock("@/lib/catalog", () => ({ getCatalog: async () => world.catalog }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const ID = "0b9f6c1e-1111-4222-8333-444455556666";
const file = (id: string, kind: CatalogFile["kind"], openInDrive?: boolean) => ({ id, name: id, kind, folder: "f", openInDrive });
const catalog = {
  folders: [],
  files: [file("pic", "photo"), file("vid", "video"), file("song", "audio"), file("old", "audio", true)],
} as unknown as Catalog;
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};
const NOTHING = { message: "" };

beforeEach(() => {
  world.member = true;
  world.catalog = catalog;
  world.query.mockReset().mockResolvedValue([{ id: ID, found: true, added: 1, files: [] }]);
});

it("keeps to what is in the archive and fits, in the order given", () => {
  const ids = (kind: "album" | "playlist") =>
    present(kind, ["gone", "song", "vid", "old", "pic", "vid"], catalog).map(({ id }) => id);
  expect(ids("album")).toEqual(["vid", "pic"]);
  expect(ids("playlist")).toEqual(["song"]);
});

it("does nothing for a stranger", async () => {
  world.member = false;
  for (const call of [
    () => choices("album"),
    () => addFiles("album", ["pic"], { id: ID }),
    () => create(NOTHING, form({ kind: "album", name: "А" })),
    () => change(NOTHING, form({ id: ID, remove: "1" })),
    () => MinePage({ searchParams: Promise.resolve({}) }),
    () => CollectionPage({ params: Promise.resolve({ id: ID }), searchParams: Promise.resolve({}) }),
  ]) {
    await expect(call()).rejects.toThrow("redirected");
  }
  expect(world.query).not.toHaveBeenCalled();
});

it("asks only for what belongs to the member", async () => {
  await choices("album");
  await addFiles("album", ["pic"], { id: ID });
  await change(NOTHING, form({ id: ID, drop: "pic" }));
  await change(NOTHING, form({ id: ID, swap: "pic vid" }));
  await change(NOTHING, form({ id: ID, rename: "1", name: "Б" }));
  expect(world.query).toHaveBeenCalledTimes(5);
  for (const [sql, values] of world.query.mock.calls) {
    expect(sql).toContain("collections.owner in (");
    expect(values[0]).toBe("me@example.org");
  }
});

it("adds only files of the archive, to a new one too", async () => {
  expect((await addFiles("album", ["gone", "song"], { id: ID })).failed).toBe(true);
  expect((await addFiles("album", ["pic"], { name: "  " })).failed).toBe(true);
  expect((await addFiles("other", ["pic"], { id: ID })).failed).toBe(true);
  expect(world.query).not.toHaveBeenCalled();
  expect(await addFiles("album", ["gone", "pic"], { name: " Моят  албум " })).toEqual({ message: "Добавено." });
  expect(world.query.mock.calls[0][1]).toEqual(["me@example.org", "album", "Моят албум"]);
  expect(world.query.mock.calls[1][1]).toEqual(["me@example.org", ID, "album", ["pic"]]);
});

it("says so when the collection is not theirs", async () => {
  world.query.mockResolvedValue([{ found: false, added: 0 }]);
  expect((await addFiles("album", ["pic"], { id: ID })).failed).toBe(true);
  world.query.mockResolvedValue([]);
  expect((await change(NOTHING, form({ id: ID, remove: "1" }))).failed).toBe(true);
  await expect(
    CollectionPage({ params: Promise.resolve({ id: ID }), searchParams: Promise.resolve({}) }),
  ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
});

it("does not ask the database about what is no id", async () => {
  expect(await createCollections(world.query).find("a@b.org", "' or 1=1")).toBeNull();
  expect(world.query).not.toHaveBeenCalled();
});
