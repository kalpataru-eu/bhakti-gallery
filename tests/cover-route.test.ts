import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cover/[name]/route";
import { createCovers } from "@/lib/drive/covers";
import type { DriveApi, RawFile } from "@/lib/drive/types";

const world = vi.hoisted(() => ({
  session: null as null | { user: { email: string; emailVerified: boolean } },
  listed: true,
  covers: undefined as unknown,
  asked: [] as string[],
}));
vi.mock("@/lib/auth", () => ({
  getAuth: () => ({ api: { getSession: async () => world.session } }),
  isAllowed: async () => world.listed,
}));
vi.mock("@/lib/drive/client", () => ({
  getCovers: () => world.covers,
  fetchMedia: async (id: string) => {
    world.asked.push(id);
    return new Response("picture", { status: id === "broken" ? 500 : 200 });
  },
}));

const file = (id: string, name: string, mimeType = "image/jpeg", parent = "covers"): RawFile => ({
  id,
  name,
  mimeType,
  parents: [parent],
});

beforeEach(() => {
  world.session = { user: { email: "listed@example.org", emailVerified: true } };
  world.listed = true;
  world.asked = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
  const files = [
    file("gita-id", "gita.jpg"),
    file("svg", "drawing.svg", "image/svg+xml"),
    file("list", "members.jpg", "application/vnd.google-apps.spreadsheet"),
    file("elsewhere", "other.jpg", "image/jpeg", "admin"),
    { ...file("gone", "old.jpg"), trashed: true },
    file("broken", "broken.jpg"),
  ];
  const api: DriveApi = { get: async () => null, list: async () => ({ files }) };
  world.covers = createCovers(api, "covers");
});

const get = (name: string) =>
  GET(new Request(`http://localhost/api/cover/${name}`), { params: Promise.resolve({ name }) });

it("gives a member the picture, kept in their own browser only", async () => {
  const response = await get("gita");
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("picture");
  expect(response.headers.get("content-type")).toBe("image/jpeg");
  expect(response.headers.get("cache-control")).toMatch(/^private/);
  expect(world.asked).toEqual(["gita-id"]);
});

it("refuses anyone else before it asks Drive", async () => {
  world.listed = false;
  expect((await get("gita")).status).toBe(403);
  world.session = null;
  expect((await get("gita")).status).toBe(401);
  expect(world.asked).toEqual([]);
});

it("hands out nothing but pictures lying in the folder", async () => {
  for (const name of ["drawing", "members", "other", "old", "missing", "gita-id"]) {
    expect((await get(name)).status, name).toBe(404);
  }
  expect(world.asked).toEqual([]);
});

it("answers a Drive failure without its details", async () => {
  expect((await get("broken")).status).toBe(502);
});
