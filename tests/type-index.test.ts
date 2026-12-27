import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scanDrive } from "@/lib/drive/client";
import { createLibrary } from "@/lib/drive/library";
import { createTypeIndex, folderKinds, type ScanFile } from "@/lib/drive/type-index";
import type { DriveApi, RawFile } from "@/lib/drive/types";
import { memoryKV } from "@/lib/kv";

const drive = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@googleapis/drive", () => ({
  auth: { JWT: class {} },
  drive: () => ({ files: { list: drive.list } }),
}));

const FOLDER = "application/vnd.google-apps.folder";
const SHORTCUT = "application/vnd.google-apps.shortcut";

const file = (id: string, parent: string, mimeType: string): RawFile => ({
  id,
  name: id,
  mimeType,
  parents: [parent],
});
const folder = (id: string, parent: string) => file(id, parent, FOLDER);
const shortcut = (id: string, parent: string, targetId: string): RawFile => ({
  ...file(id, parent, SHORTCUT),
  shortcutDetails: { targetId },
});
const root = folder("root", "top");

const kinds = (files: ScanFile[]) => {
  const index = folderKinds([root, ...files], "root");
  return {
    photo: index.photo.sort(),
    video: index.video.sort(),
    audio: index.audio.sort(),
  };
};

describe("folder kinds", () => {
  it("passes a kind up to every folder above, whatever the file order", () => {
    expect(
      kinds([
        file("song", "c", "audio/mpeg"),
        folder("c", "b"),
        folder("b", "a"),
        folder("a", "root"),
        folder("empty", "root"),
        file("clip", "a", "video/mp4"),
        file("psd", "empty", "image/x-photoshop"),
        file("pdf", "empty", "application/pdf"),
      ]),
    ).toEqual({ photo: [], video: ["a", "root"], audio: ["a", "b", "c", "root"] });
  });

  it("passes kinds through shortcuts to files and folders, in chains", () => {
    expect(
      kinds([
        folder("x", "root"),
        folder("y", "root"),
        folder("z", "root"),
        folder("files", "root"),
        folder("real", "root"),
        folder("deep", "real"),
        file("pic", "deep", "image/jpeg"),
        shortcut("s1", "x", "y"),
        shortcut("s2", "y", "real"),
        shortcut("s3", "files", "pic"),
        // A loop between two folders must end.
        shortcut("s4", "z", "x"),
        shortcut("s5", "x", "z"),
      ]).photo,
    ).toEqual(["deep", "files", "real", "root", "x", "y", "z"]);
  });

  it("counts nothing from outside the root", () => {
    expect(
      kinds([
        folder("private", "top"),
        file("secret", "private", "image/jpeg"),
        folder("a", "root"),
        shortcut("s1", "a", "private"),
        shortcut("s2", "a", "secret"),
        shortcut("s3", "a", "missing"),
        shortcut("s4", "a", "s2"),
        folder("loop1", "loop2"),
        folder("loop2", "loop1"),
        file("lost", "loop1", "audio/mpeg"),
      ]),
    ).toEqual({ photo: [], video: [], audio: [] });
  });
});

describe("filtered listing", () => {
  const files = [
    root,
    folder("talks", "root"),
    folder("pictures", "root"),
    ...Array.from({ length: 450 }, (_, i) =>
      file(`f${i}`, "root", i % 2 ? "audio/mpeg" : "image/jpeg"),
    ),
  ];
  const api: DriveApi = {
    get: async (id) => files.find((f) => f.id === id) ?? null,
    list: async (folderId, pageToken) => {
      const children = files.filter((f) => f.parents?.includes(folderId));
      const start = Number(pageToken ?? 0);
      return {
        files: children.slice(start, start + 200),
        nextPageToken: start + 200 < children.length ? String(start + 200) : undefined,
      };
    },
  };
  const library = createLibrary(api, "root");

  it("gives every match from all pages, and only folders that hold the kind", async () => {
    const listing = await library.listFolder("root", "200", {
      kind: "audio",
      folders: new Set(["root", "talks"]),
    });
    expect(listing?.next).toBeUndefined();
    expect(listing?.items.filter((i) => i.kind === "folder").map((i) => i.id)).toEqual([
      "talks",
    ]);
    expect(listing?.items.filter((i) => i.kind === "audio")).toHaveLength(225);
    expect(listing?.items).toHaveLength(226);
  });

  it("keeps all folders while they are not known", async () => {
    const listing = await library.listFolder("root", undefined, {
      kind: "video",
      folders: null,
    });
    expect(listing?.items.map((i) => i.id)).toEqual(["pictures", "talks"]);
  });
});

describe("stored index", () => {
  const scanned = [root, folder("a", "root"), file("song", "a", "audio/mpeg")];
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("is missing until built, then stale after an hour", async () => {
    const index = createTypeIndex(memoryKV(), async () => scanned, "root");
    expect(await index.read()).toBeNull();
    expect(index.isStale(null)).toBe(true);

    await index.rebuild();
    const built = await index.read();
    expect(built).toMatchObject({ audio: ["a", "root"], photo: [], video: [] });
    expect(index.isStale(built)).toBe(false);

    vi.advanceTimersByTime(60 * 60 * 1000 + 1);
    expect(index.isStale(built)).toBe(true);
    // Stale is still served.
    expect(await index.read()).toEqual(built);
  });

  it("runs one build at a time, and another once it is done", async () => {
    let finish = () => {};
    const scan = vi.fn(
      () => new Promise<ScanFile[]>((done) => (finish = () => done(scanned))),
    );
    const index = createTypeIndex(memoryKV(), scan, "root");
    const first = index.rebuild();
    await index.rebuild();
    expect(scan).toHaveBeenCalledTimes(1);
    finish();
    await first;

    const again = index.rebuild();
    await vi.waitFor(() => expect(scan).toHaveBeenCalledTimes(2));
    finish();
    await again;
  });

  it("keeps the old index after a failed build and waits before retrying", async () => {
    const scan = vi.fn(async () => scanned);
    const index = createTypeIndex(memoryKV(), scan, "root");
    await index.rebuild();
    const built = await index.read();

    scan.mockRejectedValue(new Error("Drive says no"));
    await index.rebuild();
    await index.rebuild();
    expect(scan).toHaveBeenCalledTimes(2);
    expect(await index.read()).toEqual(built);

    vi.advanceTimersByTime(300_001);
    await index.rebuild();
    expect(scan).toHaveBeenCalledTimes(3);
  });
});

describe("Drive scan", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_SA_EMAIL", "sa@example.org");
    vi.stubEnv("GOOGLE_SA_PRIVATE_KEY", "key");
    drive.list.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("reads every page of everything visible", async () => {
    drive.list
      .mockResolvedValueOnce({ data: { files: [{ id: "a" }], nextPageToken: "2" } })
      .mockResolvedValueOnce({ data: { files: [{ id: "b" }] } });
    expect(await scanDrive()).toEqual([{ id: "a" }, { id: "b" }]);
    expect(drive.list.mock.calls[1][0]).toMatchObject({
      pageToken: "2",
      pageSize: 1000,
      corpora: "allDrives",
      q: "trashed=false",
    });
  });

  it("refuses a partial answer", async () => {
    drive.list.mockResolvedValue({ data: { files: [], incompleteSearch: true } });
    await expect(scanDrive()).rejects.toThrow("Incomplete");
  });
});
