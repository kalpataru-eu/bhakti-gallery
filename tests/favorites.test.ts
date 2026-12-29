import { beforeEach, expect, it, vi } from "vitest";
import { favorite } from "@/app/(gallery)/mine/actions";
import { favoriteFolders } from "@/lib/favorites";

const world = vi.hoisted(() => ({ member: true, query: vi.fn() }));
vi.mock("@/lib/member", () => ({
  requireMember: async () => {
    if (!world.member) throw new Error("redirected");
    return { email: "Me@example.org" };
  },
}));
vi.mock("@/lib/db", () => ({ query: world.query }));
vi.mock("@/lib/catalog", () => ({ getCatalog: async () => ({ folders: [{ id: "talks" }], files: [{ id: "song" }] }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const ID = "0b9f6c1e-1111-4222-8333-444455556666";
beforeEach(() => {
  world.member = true;
  world.query.mockReset().mockResolvedValue([{}]);
});

it("does nothing for a stranger", async () => {
  world.member = false;
  await expect(favorite("folder", "talks", true)).rejects.toThrow("redirected");
  expect(world.query).not.toHaveBeenCalled();
});

it("marks only folders of the archive, and for the sender alone", async () => {
  expect(await favorite("folder", "secret", true)).toBe(false);
  expect(await favorite("other", "talks", true)).toBe(false);
  expect(world.query).not.toHaveBeenCalled();
  expect(await favorite("folder", "talks", true)).toBe(true);
  expect(world.query.mock.calls[0][1]).toEqual(["me@example.org", "talks"]);
  expect(await favorite("folder", "gone", false)).toBe(true);
  expect(world.query.mock.calls[1][0]).toContain("favorite_folders.owner in (");
});

it("marks a single file of the archive", async () => {
  expect(await favorite("file", "talks", true)).toBe(false);
  expect(world.query).not.toHaveBeenCalled();
  expect(await favorite("file", "song", true)).toBe(true);
  expect(world.query.mock.calls[0][0]).toContain("into favorite_files");
  expect(await favorite("file", "gone", false)).toBe(true);
  expect(world.query.mock.calls[1][0]).toContain("favorite_files.owner in (");
});

it("marks only an album of their own", async () => {
  expect(await favorite("collection", ID, true)).toBe(true);
  expect(world.query.mock.calls[0][0]).toContain("collections.owner in (");
  expect(world.query.mock.calls[0][1]).toEqual(["me@example.org", ID, true]);
  world.query.mockResolvedValue([]);
  expect(await favorite("collection", ID, true)).toBe(false);
});

it("leaves the pages without hearts when the database is down", async () => {
  world.query.mockRejectedValue(new Error("down"));
  expect(await favoriteFolders(world.query, "me@example.org")).toBeNull();
  expect(await favorite("folder", "talks", true)).toBe(false);
});
