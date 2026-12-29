import { describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/folder-photo/[id]/route";
import { COLORS, createFolderLooks, folderLooks, isColor, isLight, lookOf } from "@/lib/folder-looks";

const world = vi.hoisted(() => ({ member: 401 as number | { email: string }, photo: null as Buffer | null, asked: 0 }));
vi.mock("@/lib/member", () => ({ checkMember: async () => world.member }));
vi.mock("@/lib/db", () => ({
  query: async () => {
    world.asked++;
    return [{ photo: world.photo }];
  },
}));

describe("the looks of the main folders", () => {
  it("give an unknown folder a plain one", () => {
    expect(lookOf("new")).toMatchObject({ sign: "folder" });
    expect(lookOf("constructor")).toMatchObject({ sign: "folder" });
  });

  it("offer colours that can be saved and carry white", () => {
    for (const color of COLORS) expect([color, isColor(color), isLight(color)]).toEqual([color, true, false]);
  });

  it("take only a plain colour", () => {
    for (const bad of ["", "red", "#fff", "#FFFFFF", "#12345g", "#123456;x", "#123456\n"]) expect(isColor(bad)).toBe(false);
  });

  it("draw in dark on a light colour", () => {
    expect(isLight("#ffffff")).toBe(true);
    expect(isLight("#ffc21a")).toBe(true);
    expect(isLight("#000000")).toBe(false);
  });
});

describe("what an admin changed", () => {
  it("is read by folder", async () => {
    const query = vi.fn(async () => [{ folder: "a", color: "#123456", photo: null }, { folder: "b", color: null, photo: "17" }]);
    expect(await createFolderLooks(query as never).all()).toEqual({ a: { color: "#123456" }, b: { photo: "17" } });
  });

  it("is left out when the database does not answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = async () => {
      throw new Error("no");
    };
    expect(await folderLooks(broken as never)).toEqual({});
  });
});

it("gives a folder's photo to members only", async () => {
  const id = "1U7jR7XVxACc-AlD_i1am5h8_AeKD6amf";
  const ask = () => GET(new Request("https://x.example/"), { params: Promise.resolve({ id }) });
  for (const status of [401, 403]) {
    world.member = status;
    expect((await ask()).status).toBe(status);
  }
  expect(world.asked).toBe(0);
  world.member = { email: "me@example.org" };
  expect((await ask()).status).toBe(404);
  world.photo = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  const answer = await ask();
  expect(answer.status).toBe(200);
  expect(answer.headers.get("cache-control")).toContain("private");
});
