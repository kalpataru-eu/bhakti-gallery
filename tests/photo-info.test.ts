import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/photo/[id]/route";
import { savePlace } from "@/app/(gallery)/f/[id]/actions";
import { createLibrary } from "@/lib/drive/library";
import type { RawFile } from "@/lib/drive/types";
import { cameraName, photoDate, readExif } from "@/lib/photo-info";

const world = vi.hoisted(() => ({
  session: null as null | { user: { email: string; emailVerified: boolean } },
  library: undefined as unknown,
  details: vi.fn(),
  query: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({
  getAuth: () => ({ api: { getSession: async () => world.session } }),
  isAllowed: async (email: string) => email.endsWith("@example.org"),
  isAdmin: async (email: string) => email === "boss@example.org",
}));
vi.mock("@/lib/drive/client", () => ({ getLibrary: () => world.library, photoDetails: world.details }));
vi.mock("@/lib/db", () => ({ query: world.query }));

const FOLDER = "application/vnd.google-apps.folder";
const file = (id: string, parent: string, mimeType: string, name = id): RawFile => ({ id, name, mimeType, parents: [parent] });
const as = (email: string) => (world.session = { user: { email, emailVerified: true } });

beforeEach(() => {
  as("user@example.org");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const files = [
    file("root", "top", FOLDER, "Public"),
    file("mela", "root", FOLDER, "2021-08 Mela"),
    file("album", "mela", FOLDER, "Pictures"),
    file("photo", "album", "image/jpeg", "a.jpg"),
    file("song", "album", "audio/mpeg"),
    file("secret", "top", "image/jpeg"),
  ];
  world.library = createLibrary(
    { get: async (id) => files.find((one) => one.id === id) ?? null, list: async () => ({ files: [] }) },
    "root",
  );
  world.details.mockReset().mockResolvedValue({ time: "2021:08:17 17:07:55", camera: "NIKON D5600", width: 3, height: 2 });
  world.query.mockReset().mockResolvedValue([]);
});

const get = (id: string) =>
  GET(new Request(`http://localhost/api/photo/${id}`), { params: Promise.resolve({ id }) });

it("tells a member about a photo, with the place of the nearest folder", async () => {
  world.query.mockResolvedValue([
    { folder: "album", place: "Лудащо" },
    { folder: "mela", place: "Унгария" },
  ]);
  const response = await get("photo");
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.json()).toMatchObject({
    date: "17 август 2021, 17:07",
    fromFolder: false,
    place: "Лудащо",
    album: { id: "album", name: "Pictures" },
    size: "3 × 2",
  });
  expect(world.query.mock.calls[0][1]).toEqual([["root", "mela", "album"]]);
});

it("falls back to the year of the folder, and does without the database", async () => {
  world.details.mockResolvedValue({});
  world.query.mockRejectedValue(new Error("down"));
  const info = await (await get("photo")).json();
  expect(info).toMatchObject({ date: "2021", fromFolder: true });
  expect(info.place).toBeUndefined();
});

it("refuses strangers, files outside the root and what is not a photo", async () => {
  for (const id of ["secret", "song", "album", "missing", "a'b"]) expect((await get(id)).status, id).toBe(404);
  as("stranger@example.com");
  expect((await get("photo")).status).toBe(403);
  world.session = null;
  expect((await get("photo")).status).toBe(401);
  expect(world.details).not.toHaveBeenCalled();
});

function save(folder: string, place: string) {
  const form = new FormData();
  form.set("folder", folder);
  form.set("place", place);
  return savePlace({ message: "" }, form);
}

it("lets only an admin name the place, and only of a folder in the root", async () => {
  await expect(save("mela", "София")).rejects.toThrow();
  world.session = null;
  await expect(save("mela", "София")).rejects.toThrow();
  as("boss@example.org");
  for (const id of ["secret", "photo", "missing"]) expect((await save(id, "София")).failed, id).toBe(true);
  expect((await save("mela", "а".repeat(101))).failed).toBe(true);
  expect(world.query).not.toHaveBeenCalled();
  expect((await save("mela", "  Лудащо,  Унгария ")).failed).toBeUndefined();
  expect(world.query.mock.calls[0][1]).toEqual(["mela", "Лудащо, Унгария", "boss@example.org"]);
  await save("mela", " ");
  expect(world.query.mock.calls[1][0]).toMatch(/^delete/);
});

it("writes dates and cameras for people", () => {
  expect(photoDate("2026:05:05 04:30:03", 2026)).toBe("5 май 2026, 04:30");
  for (const bad of [undefined, "", "0000:00:00 00:00:00", "2021:13:01 00:00:00", "2099:01:01 00:00:00"]) {
    expect(photoDate(bad, 2026)).toBeUndefined();
  }
  expect(cameraName("NIKON CORPORATION", "NIKON D5600")).toBe("NIKON D5600");
  expect(cameraName("samsung", "SM-N970F")).toBe("Samsung SM-N970F");
  expect(cameraName()).toBeUndefined();
});

it("reads the time and camera out of a JPEG, and nothing out of rubbish", () => {
  // Little-endian: the model and a pointer to the inner list, which holds the time.
  const tiff = Buffer.alloc(100);
  tiff.write("II*\0", 0, "latin1");
  tiff.writeUInt32LE(8, 4);
  const entry = (at: number, tag: number, type: number, count: number, value: number) => {
    tiff.writeUInt16LE(tag, at);
    tiff.writeUInt16LE(type, at + 2);
    tiff.writeUInt32LE(count, at + 4);
    tiff.writeUInt32LE(value, at + 8);
  };
  tiff.writeUInt16LE(2, 8);
  entry(10, 0x0110, 2, 6, 60);
  entry(22, 0x8769, 4, 1, 38);
  tiff.writeUInt16LE(1, 38);
  entry(40, 0x9003, 2, 20, 70);
  tiff.write("D5600\0", 60, "latin1");
  tiff.write("2021:08:17 17:07:55\0", 70, "latin1");
  const head = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xe1, 0, 108]);
  const jpeg = Buffer.concat([head, Buffer.from("Exif\0\0", "latin1"), tiff]);
  expect(readExif(jpeg)).toEqual({ time: "2021:08:17 17:07:55", camera: "D5600" });
  expect(readExif(jpeg.subarray(0, 60))).toEqual({});
  expect(readExif(Buffer.from("not a photo"))).toEqual({});
  expect(readExif(new Uint8Array())).toEqual({});
});
