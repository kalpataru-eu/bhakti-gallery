import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { GET, maxDuration } from "@/app/api/audio/[id]/route";
import { createLibrary } from "@/lib/drive/library";
import type { DriveApi, RawFile } from "@/lib/drive/types";
import { CHUNK, parseRange } from "@/lib/range";

const world = vi.hoisted(() => ({
  session: null as null | { user: { email: string; emailVerified: boolean } },
  listed: true,
  library: undefined as unknown,
  media: undefined as unknown as Mock<
    (id: string, range: string | null, signal: AbortSignal) => Promise<Response>
  >,
}));
vi.mock("@/lib/auth", () => ({
  getAuth: () => ({ api: { getSession: async () => world.session } }),
  isAllowed: async () => world.listed,
}));
vi.mock("@/lib/drive/client", () => ({
  getLibrary: () => world.library,
  fetchMedia: (id: string, range: string | null, signal: AbortSignal) => world.media(id, range, signal),
}));

const ROOT = "root";
const SIZE = 10 * 1024 * 1024;
const SHORTCUT = "application/vnd.google-apps.shortcut";

const file = (id: string, parent: string, mimeType: string, size = SIZE): RawFile => ({
  id,
  name: id,
  mimeType,
  size: String(size),
  parents: [parent],
});
const shortcut = (id: string, parent: string, targetId: string): RawFile => ({
  ...file(id, parent, SHORTCUT),
  shortcutDetails: { targetId },
});

/** Drive answering a range of a file of `size` bytes. */
const drive = (size = SIZE) =>
  vi.fn(async (_id: string, range: string | null) => {
    if (!range) {
      return new Response("all", { status: 200, headers: { "content-length": String(size) } });
    }
    const [, start, end] = /bytes=(\d+)-(\d+)/.exec(range)!;
    return new Response("part", {
      status: 206,
      headers: {
        "content-length": String(Number(end) - Number(start) + 1),
        "content-range": `bytes ${start}-${end}/${size}`,
        "x-goog-secret": "upstream",
      },
    });
  });

beforeEach(() => {
  world.session = { user: { email: "listed@example.org", emailVerified: true } };
  world.listed = true;
  world.media = drive();
  const all = [
    file(ROOT, "top", "application/vnd.google-apps.folder"),
    file("song", ROOT, "audio/mpeg"),
    file("ogg", ROOT, "application/ogg"),
    file("wma", ROOT, "audio/x-ms-wma"),
    file("vid", ROOT, "video/mp4"),
    file("outside", "top", "audio/mpeg"),
    shortcut("link", ROOT, "song"),
    shortcut("leak", ROOT, "outside"),
  ];
  const api: DriveApi = {
    get: async (id) => all.find((f) => f.id === id) ?? null,
    list: async () => ({ files: [] }),
  };
  world.library = createLibrary(api, ROOT);
});

const get = (id: string, range?: string, signal?: AbortSignal) =>
  GET(
    new Request(`http://localhost/api/audio/${id}`, {
      headers: range ? { range } : {},
      signal,
    }),
    { params: Promise.resolve({ id }) },
  );

describe("audio route access", () => {
  const refused = async (id: string, status: number) => {
    const response = await get(id, "bytes=0-");
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("location")).toBeNull();
    expect(world.media).not.toHaveBeenCalled();
  };

  it("answers 401 without a session", async () => {
    world.session = null;
    await refused("song", 401);
  });

  it("answers 403 to an unverified or unlisted email", async () => {
    world.session!.user.emailVerified = false;
    await refused("song", 403);
    world.session!.user.emailVerified = true;
    world.listed = false;
    await refused("song", 403);
  });

  it.each(["missing", "bad id!", "outside", "leak", "vid", "wma", ROOT])(
    "answers 404 for %s",
    (id) => refused(id, 404),
  );

  it("follows a shortcut inside the root to its target", async () => {
    expect((await get("link")).status).toBe(200);
    expect(world.media.mock.calls[0][0]).toBe("song");
  });
});

describe("audio route bytes", () => {
  it("sends a capped part with its headers, and nothing else of Drive's", async () => {
    const response = await get("song", "bytes=0-");
    expect(response.status).toBe(206);
    expect(Object.fromEntries(response.headers)).toEqual({
      "accept-ranges": "bytes",
      "cache-control": "private, no-store",
      "content-length": String(CHUNK),
      "content-range": `bytes 0-${CHUNK - 1}/${SIZE}`,
      "content-type": "audio/mpeg",
      "x-content-type-options": "nosniff",
    });
    expect(world.media.mock.calls[0][1]).toBe(`bytes=0-${CHUNK - 1}`);
    expect(await response.text()).toBe("part");
  });

  it("sends the whole file when no range is asked for", async () => {
    const response = await get("ogg");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("audio/ogg");
    expect(response.headers.get("content-length")).toBe(String(SIZE));
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(world.media.mock.calls[0][1]).toBeNull();
  });

  it("answers 416 itself to a range past the end", async () => {
    const response = await get("song", `bytes=${SIZE}-`);
    expect(response.status).toBe(416);
    expect(response.headers.get("content-range")).toBe(`bytes */${SIZE}`);
    expect(world.media).not.toHaveBeenCalled();
  });

  it("hands the client's abort signal to Drive", async () => {
    const stop = new AbortController();
    await get("song", "bytes=0-", stop.signal);
    const signal = world.media.mock.calls[0][2] as AbortSignal;
    expect(signal.aborted).toBe(false);
    stop.abort();
    expect(signal.aborted).toBe(true);
  });

  it.each([403, 404, 500, 200])("answers 502 when Drive says %i", async (status) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    world.media = vi.fn(async () => new Response("secret upstream body", { status }));
    const response = await get("song", "bytes=0-");
    expect(response.status).toBe(502);
    expect(await response.text()).toBe("");
    log.mockRestore();
  });

  it("answers 502 without logging a thrown message", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    world.media = vi.fn(async () => {
      throw new Error("Bearer secret-token");
    });
    const response = await get("song");
    expect(response.status).toBe(502);
    expect(await response.text()).toBe("");
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-token");
    log.mockRestore();
  });

  it("sets a time limit", () => {
    expect(maxDuration).toBe(300);
  });
});

describe("parseRange", () => {
  it.each([
    [null, null],
    ["items=0-1", null],
    ["bytes=0-1", { start: 0, end: 1 }],
    ["bytes=10-", { start: 10, end: 99 }],
    ["bytes=10-500", { start: 10, end: 99 }],
    ["bytes=-5", { start: 95, end: 99 }],
    ["bytes=-500", { start: 0, end: 99 }],
    ["bytes=100-", "unsatisfiable"],
    ["bytes=-0", "unsatisfiable"],
    ["bytes=5-2", "unsatisfiable"],
    ["bytes=-", "unsatisfiable"],
    ["bytes=a-b", "unsatisfiable"],
    ["bytes=0-1,3-4", "unsatisfiable"],
  ])("%s", (header, expected) => {
    expect(parseRange(header, 100)).toEqual(expected);
  });

  it("caps open, closed and suffix ranges", () => {
    const size = 3 * CHUNK;
    expect(parseRange("bytes=7-", size)).toEqual({ start: 7, end: CHUNK + 6 });
    expect(parseRange(`bytes=0-${size}`, size)).toEqual({ start: 0, end: CHUNK - 1 });
    expect(parseRange(`bytes=-${2 * CHUNK}`, size)).toEqual({ start: CHUNK, end: 2 * CHUNK - 1 });
  });

  it("has nothing to give of an empty file", () => {
    expect(parseRange("bytes=0-", 0)).toBe("unsatisfiable");
    expect(parseRange("bytes=-1", 0)).toBe("unsatisfiable");
  });
});
