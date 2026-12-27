import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cachedDriveApi, googleDriveApi } from "@/lib/drive/client";
import { createLibrary } from "@/lib/drive/library";
import type { DriveApi, RawFile } from "@/lib/drive/types";
import { memoryKV } from "@/lib/kv";

const drive = vi.hoisted(() => ({
  get: vi.fn(),
  list: vi.fn(),
  jwt: vi.fn(),
}));
vi.mock("@googleapis/drive", () => ({
  auth: {
    JWT: class {
      constructor(options: unknown) {
        drive.jwt(options);
      }
    },
  },
  drive: () => ({ files: { get: drive.get, list: drive.list } }),
}));

const FOLDER = "application/vnd.google-apps.folder";
const SHORTCUT = "application/vnd.google-apps.shortcut";

const file = (id: string, parent: string | null, mimeType: string, name = id): RawFile => ({
  id,
  name,
  mimeType,
  parents: parent ? [parent] : [],
});
const folder = (id: string, parent: string | null, name = id) =>
  file(id, parent, FOLDER, name);
const shortcut = (id: string, parent: string, targetId: string, name = id): RawFile => ({
  ...file(id, parent, SHORTCUT, name),
  shortcutDetails: { targetId },
});

// Like Drive, "list" returns the children of a folder in pages of 200.
function fakeApi(files: RawFile[]) {
  const all = [folder("root", "drive-top", "Public"), ...files];
  const get = vi.fn(async (id: string) => all.find((f) => f.id === id) ?? null);
  const list = vi.fn(async (folderId: string, pageToken?: string) => {
    const children = all.filter((f) => f.parents?.includes(folderId));
    const start = Number(pageToken ?? 0);
    return {
      files: children.slice(start, start + 200),
      nextPageToken: start + 200 < children.length ? String(start + 200) : undefined,
    };
  });
  return { get, list } satisfies DriveApi;
}
const library = (files: RawFile[]) => createLibrary(fakeApi(files), "root");

// A private tree the root does not contain.
const outside = [
  folder("private", "drive-top", "Private"),
  file("secret", "private", "image/jpeg", "secret.jpg"),
];

describe("containment", () => {
  it("returns null for an id outside the root", async () => {
    const lib = library(outside);
    for (const id of ["private", "secret", "drive-top", "missing"]) {
      expect(await lib.listFolder(id)).toBeNull();
      expect(await lib.getItem(id)).toBeNull();
      expect(await lib.siblings(id)).toEqual([]);
    }
  });

  it("never lists a folder outside the root", async () => {
    const api = fakeApi(outside);
    const lib = createLibrary(api, "root");
    await lib.listFolder("private");
    await lib.siblings("secret");
    expect(api.list).not.toHaveBeenCalled();
  });

  it("rejects a malformed id without asking Drive", async () => {
    const api = fakeApi([]);
    const lib = createLibrary(api, "root");
    for (const id of ["", "x' in parents or 'y", "../root", "a b"]) {
      expect(await lib.listFolder(id)).toBeNull();
      expect(await lib.getItem(id)).toBeNull();
    }
    expect(api.get).not.toHaveBeenCalled();
    expect(api.list).not.toHaveBeenCalled();
  });

  it("returns null for a parent cycle", async () => {
    const lib = library([folder("a", "b"), folder("b", "a"), folder("self", "self")]);
    expect(await lib.listFolder("a")).toBeNull();
    expect(await lib.getItem("self")).toBeNull();
  });

  it("returns null for a trashed file or a file in a trashed folder", async () => {
    const lib = library([
      { ...folder("bin", "root"), trashed: true },
      file("in-bin", "bin", "image/jpeg"),
      { ...file("gone", "root", "image/jpeg"), trashed: true },
    ]);
    for (const id of ["bin", "in-bin", "gone"]) expect(await lib.getItem(id)).toBeNull();
  });

  it("drops listed files that are not children of the folder", async () => {
    const api = fakeApi(outside);
    api.list.mockResolvedValue({
      files: [file("secret", "private", "image/jpeg")],
      nextPageToken: undefined,
    });
    const listing = await createLibrary(api, "root").listFolder("root", "foreign-token");
    expect(listing?.items).toEqual([]);
  });
});

describe("shortcuts", () => {
  it("follows a shortcut whose target is inside the root", async () => {
    const lib = library([
      folder("talks", "root"),
      file("talk", "talks", "audio/mpeg", "talk.mp3"),
      shortcut("s1", "root", "talk", "Best talk"),
      shortcut("s2", "root", "talks", "All talks"),
    ]);
    const listing = await lib.listFolder("root");
    expect(listing?.items.map((i) => [i.id, i.name, i.kind])).toEqual([
      ["talks", "talks", "folder"],
      ["talk", "Best talk", "audio"],
    ]);
    expect(await lib.getItem("s1")).toMatchObject({ id: "talk", kind: "audio" });
    expect((await lib.listFolder("s2"))?.folder).toEqual({ id: "talks", name: "talks" });
  });

  it("lists a file once, preferring the real file over its shortcuts", async () => {
    const lib = library([
      shortcut("s1", "root", "a", "A first"),
      file("a", "root", "audio/mpeg", "real a"),
      file("b", "root", "audio/mpeg", "real b"),
      shortcut("s2", "root", "b", "Z last"),
      folder("other", "root"),
      file("c", "other", "audio/mpeg", "c"),
      shortcut("s3", "root", "c", "c one"),
      shortcut("s4", "root", "c", "c two"),
    ]);
    const names = (await lib.listFolder("root"))!.items.map((i) => i.name);
    expect(names).toEqual(["other", "c one", "real a", "real b"]);
    expect((await lib.siblings("a")).map((i) => i.id)).toEqual(["c", "a", "b"]);
  });

  it("lists a file once when its shortcut is on another page", async () => {
    const lib = library([
      shortcut("s", "root", "t0", "0 shortcut"),
      ...Array.from({ length: 200 }, (_, i) => file(`t${i + 1}`, "root", "audio/mpeg")),
      file("t0", "root", "audio/mpeg"),
    ]);
    const first = await lib.listFolder("root");
    expect(first!.items.map((i) => i.id)).not.toContain("t0");
    const ids = (await lib.siblings("t1")).map((i) => i.id);
    expect(ids).toHaveLength(201);
    expect(new Set(ids).size).toBe(201);
  });

  it("lists once a file that two pages reach through shortcuts", async () => {
    const lib = library([
      folder("other", "drive-top"),
      folder("in", "root"),
      file("c", "in", "audio/mpeg"),
      file("own", "root", "audio/mpeg"),
      shortcut("s1", "root", "c"),
      ...Array.from({ length: 200 }, (_, i) => file(`t${i}`, "root", "audio/mpeg")),
      shortcut("s2", "root", "c"),
    ]);
    const ids = (await lib.siblings("own")).map((i) => i.id);
    expect(ids.filter((id) => id === "c")).toHaveLength(1);
  });

  it("resolves at most 5 shortcuts at a time", async () => {
    const files = Array.from({ length: 30 }, (_, i) => [
      file(`f${i}`, "other", "audio/mpeg"),
      shortcut(`s${i}`, "root", `f${i}`),
    ]).flat();
    const api = fakeApi([folder("other", "root"), ...files]);
    let running = 0;
    let most = 0;
    const get = api.get.getMockImplementation()!;
    api.get.mockImplementation(async (id) => {
      most = Math.max(most, ++running);
      await new Promise((done) => setImmediate(done));
      running--;
      return get(id);
    });
    const listing = await createLibrary(api, "root").listFolder("root");
    expect(listing?.items).toHaveLength(31);
    expect(most).toBe(5);
  });

  it("drops a shortcut whose target is outside", async () => {
    const lib = library([
      ...outside,
      shortcut("s1", "root", "secret"),
      shortcut("s2", "root", "private"),
      shortcut("s3", "root", "missing"),
      shortcut("s4", "root", "s4"),
    ]);
    expect((await lib.listFolder("root"))?.items).toEqual([]);
    for (const id of ["s1", "s2", "s3", "s4"]) {
      expect(await lib.getItem(id)).toBeNull();
      expect(await lib.listFolder(id)).toBeNull();
    }
  });

  it("does not resolve a shortcut that itself lies outside the root", async () => {
    const lib = library([
      ...outside,
      file("open", "root", "image/jpeg"),
      shortcut("s", "private", "open", "private name"),
    ]);
    expect(await lib.getItem("s")).toBeNull();
  });
});

describe("items", () => {
  it("keeps only folders and media", async () => {
    const types = {
      dir: FOLDER,
      jpg: "image/jpeg",
      heic: "image/heif",
      mp4: "video/mp4",
      "3gp": "video/3gpp",
      mp3: "audio/mpeg",
      ogg: "application/ogg",
      pdf: "application/pdf",
      zip: "application/zip",
      psd: "image/x-photoshop",
      cdr: "image/x-coreldraw",
      cpt: "image/x-corelphotopaint",
      doc: "application/msword",
      gdoc: "application/vnd.google-apps.document",
    };
    const lib = library(Object.entries(types).map(([id, type]) => file(id, "root", type)));
    const items = (await lib.listFolder("root"))!.items;
    expect(Object.fromEntries(items.map((i) => [i.id, i.kind]))).toEqual({
      dir: "folder",
      jpg: "photo",
      heic: "photo",
      mp4: "video",
      "3gp": "video",
      mp3: "audio",
      ogg: "audio",
    });
    expect(await lib.getItem("pdf")).toBeNull();
    expect(await lib.listFolder("jpg")).toBeNull();
  });

  it("gives the size as a number", async () => {
    const lib = library([{ ...file("a", "root", "audio/mpeg"), size: "1234" }]);
    expect(await lib.getItem("a")).toEqual({
      id: "a",
      name: "a",
      kind: "audio",
      mimeType: "audio/mpeg",
      size: 1234,
      openInDrive: false,
    });
  });

  it("orders folders first, then natural order", async () => {
    const lib = library([
      file("f10", "root", "audio/mpeg", "Лекция 10"),
      file("f2", "root", "audio/mpeg", "Лекция 2"),
      folder("d10", "root", "Ден 10"),
      folder("d9", "root", "Ден 9"),
    ]);
    expect((await lib.listFolder("root"))?.items.map((i) => i.name)).toEqual([
      "Ден 9",
      "Ден 10",
      "Лекция 2",
      "Лекция 10",
    ]);
  });

  it("marks wma and realaudio openInDrive", async () => {
    const types = [
      "audio/x-ms-wma",
      "video/x-ms-wma",
      "audio/x-pn-realaudio",
      "audio/vnd.rn-realaudio",
      "audio/x-realaudio",
      "application/vnd.rn-realmedia",
    ];
    const lib = library(types.map((type, i) => file(`a${i}`, "root", type)));
    const items = (await lib.listFolder("root"))!.items;
    expect(items).toHaveLength(types.length);
    expect(items.every((i) => i.kind === "audio" && i.openInDrive)).toBe(true);
  });

  it("gives crumbs from the root down to the parent", async () => {
    const lib = library([folder("y", "root", "2020"), folder("m", "y", "July")]);
    expect(await lib.listFolder("m")).toEqual({
      folder: { id: "m", name: "July" },
      crumbs: [
        { id: "root", name: "Public" },
        { id: "y", name: "2020" },
      ],
      items: [],
      next: undefined,
    });
    expect((await lib.listFolder("root"))?.crumbs).toEqual([]);
  });
});

describe("page tokens", () => {
  const files = [file("a", "root", "image/jpeg")];
  const failWith = (status: number) => {
    const api = fakeApi(files);
    const list = api.list.getMockImplementation()!;
    api.list.mockImplementation(async (id, token) => {
      if (token) throw Object.assign(new Error("Drive says no"), { status });
      return list(id, token);
    });
    return createLibrary(api, "root");
  };

  it("shows the first page for a forged or expired token", async () => {
    const lib = failWith(400);
    expect(await lib.listFolder("root", "stale")).toEqual(await lib.listFolder("root"));
  });

  it("passes on other Drive errors", async () => {
    await expect(failWith(429).listFolder("root", "n")).rejects.toThrow("Drive says no");
  });
});

describe("large folders", () => {
  const many = Array.from({ length: 1200 }, (_, i) =>
    file(`t${i}`, "root", "audio/mpeg", `Track ${i}`),
  );

  it("pages a large folder", async () => {
    const lib = library(many);
    const first = await lib.listFolder("root");
    expect(first?.items).toHaveLength(200);
    expect(first?.next).toBeDefined();
    const second = await lib.listFolder("root", first!.next);
    expect(second?.items[0].id).toBe("t200");
  });

  it("finds siblings across every page, same kind only", async () => {
    const lib = library([file("p", "root", "image/jpeg"), ...many]);
    const siblings = await lib.siblings("t700");
    expect(siblings).toHaveLength(1200);
    expect(siblings.map((i) => i.id)).toEqual(many.map((f) => f.id));
  });
});

describe("cachedDriveApi", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("caches get and list for 15 minutes, per id and page", async () => {
    const api = fakeApi([file("a", "root", "image/jpeg")]);
    const cached = cachedDriveApi(api, memoryKV());
    const ask = async () => [
      await cached.get("a"),
      await cached.get("missing"),
      await cached.list("root"),
      await cached.list("root", "200"),
    ];
    const first = await ask();
    vi.advanceTimersByTime(15 * 60_000 - 1);
    expect(await ask()).toEqual(first);
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(api.list).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    await ask();
    expect(api.get).toHaveBeenCalledTimes(4);
    expect(api.list).toHaveBeenCalledTimes(4);
  });

  it("still answers from Drive when the cache store fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fail = async () => {
      throw new Error("store down");
    };
    const api = fakeApi([]);
    const cached = cachedDriveApi(api, { ...memoryKV(), get: fail, set: fail });
    expect(await cached.get("root")).toMatchObject({ id: "root" });
  });

  it("does not cache a Drive error", async () => {
    const api = fakeApi([]);
    api.get.mockRejectedValueOnce(new Error("rate limit"));
    const cached = cachedDriveApi(api, memoryKV());
    await expect(cached.get("root")).rejects.toThrow("rate limit");
    expect(await cached.get("root")).toMatchObject({ id: "root" });
  });
});

describe("googleDriveApi", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_SA_EMAIL", "sa@example.test");
    vi.stubEnv("GOOGLE_SA_PRIVATE_KEY", "test\\nkey");
    drive.get.mockReset();
    drive.list.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("signs in read-only", () => {
    googleDriveApi();
    expect(drive.jwt).toHaveBeenLastCalledWith({
      email: "sa@example.test",
      key: "test\nkey",
      scopes: ["https://www.googleapis.com/auth/drive.readonly"],
    });
  });

  it("lists a folder with the required query", async () => {
    drive.list.mockResolvedValue({ data: { files: [{ id: "a" }], nextPageToken: "n" } });
    expect(await googleDriveApi().list("abc", "tok")).toEqual({
      files: [{ id: "a" }],
      nextPageToken: "n",
    });
    expect(drive.list.mock.lastCall?.[0]).toMatchObject({
      q: "'abc' in parents and trashed=false",
      orderBy: "folder,name_natural",
      pageSize: 200,
      pageToken: "tok",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    await expect(googleDriveApi().list("x' or '1")).rejects.toThrow();
    expect(drive.list).toHaveBeenCalledTimes(1);
  });

  it("gets a file, with null only for not found", async () => {
    drive.get.mockResolvedValueOnce({ data: { id: "a" } });
    expect(await googleDriveApi().get("a")).toEqual({ id: "a" });
    expect(drive.get.mock.lastCall?.[0]).toMatchObject({
      fileId: "a",
      supportsAllDrives: true,
    });
    drive.get.mockRejectedValueOnce({ status: 404 });
    expect(await googleDriveApi().get("a")).toBeNull();
    drive.get.mockRejectedValueOnce({ status: 403 });
    await expect(googleDriveApi().get("a")).rejects.toEqual({ status: 403 });
  });
});
