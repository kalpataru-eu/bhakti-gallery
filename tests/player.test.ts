import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import AudioPage from "@/app/(gallery)/a/[id]/page";
import VideoPage from "@/app/(gallery)/v/[id]/page";
import { createLibrary } from "@/lib/drive/library";
import type { DriveApi, RawFile } from "@/lib/drive/types";
import { audioUrl, createDeck, nextTrack } from "@/lib/player";

const world = vi.hoisted(() => ({
  calls: [] as string[],
  member: true,
  library: undefined as unknown,
}));
vi.mock("@/lib/member", () => ({
  requireMember: async () => {
    world.calls.push("member");
    if (!world.member) throw new Error("redirected");
    return { email: "listed@example.org" };
  },
}));
vi.mock("@/lib/drive/client", async (original) => ({
  ...(await original<typeof import("@/lib/drive/client")>()),
  getLibrary: () => {
    world.calls.push("library");
    return world.library;
  },
}));

const ROOT = "root";
const FOLDER = "application/vnd.google-apps.folder";
const NOT_FOUND = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };
const KEY = "test-browser-key";

const file = (id: string, parent: string, mimeType: string, name = id): RawFile => ({
  id,
  name,
  mimeType,
  parents: [parent],
});

/** A folder of files served `size` at a time. */
function use(files: RawFile[], size = 100) {
  const all = [file(ROOT, "top", FOLDER, "Public"), ...files];
  const api: DriveApi = {
    get: async (id) => all.find((f) => f.id === id) ?? null,
    list: async (folderId, pageToken) => {
      const inside = all.filter((f) => f.parents?.includes(folderId));
      const from = Number(pageToken ?? 0);
      return {
        files: inside.slice(from, from + size),
        nextPageToken: from + size < inside.length ? String(from + size) : undefined,
      };
    },
  };
  world.library = createLibrary(api, ROOT);
}

const open = (page: typeof AudioPage, id: string) =>
  page({ params: Promise.resolve({ id }) });
const html = async (page: Promise<ReactElement>) =>
  renderToStaticMarkup(createElement("main", null, await page));

beforeEach(() => {
  world.calls = [];
  world.member = true;
  vi.stubEnv("GOOGLE_API_KEY", KEY);
  use([
    file("vid", ROOT, "video/mp4", "Лекция.mp4"),
    file("one", ROOT, "audio/mpeg", "1.mp3"),
    file("pic", ROOT, "image/jpeg"),
    file("wma", ROOT, "audio/x-ms-wma", "2.wma"),
    file("two", ROOT, "audio/mpeg", "10.mp3"),
    file("sub", ROOT, FOLDER),
    file("hidden", "top", "audio/mpeg"),
    file("film", "top", "video/mp4"),
  ]);
});
afterAll(() => {
  vi.unstubAllEnvs();
});

describe("player pages", () => {
  it.each([
    ["video", VideoPage, "vid"],
    ["audio", AudioPage, "one"],
  ])("%s: checks the member before touching the library", async (_, page, id) => {
    await open(page, id);
    expect(world.calls.slice(0, 2)).toEqual(["member", "library"]);
    world.calls = [];
    world.member = false;
    await expect(open(page, id)).rejects.toThrow("redirected");
    expect(world.calls).toEqual(["member"]);
  });

  it("answer 404 on /a/ for anything but audio inside the root", async () => {
    for (const id of ["vid", "pic", "sub", "hidden", "missing", "bad id!"]) {
      await expect(open(AudioPage, id)).rejects.toMatchObject(NOT_FOUND);
    }
  });

  it("answer 404 on /v/ for anything but a video inside the root", async () => {
    for (const id of ["one", "wma", "pic", "sub", "film", "missing", "bad id!"]) {
      await expect(open(VideoPage, id)).rejects.toMatchObject(NOT_FOUND);
    }
  });

  it("embed Drive's preview for a video, without the API key", async () => {
    const out = await html(open(VideoPage, "vid"));
    expect(out).toContain('src="https://drive.google.com/file/d/vid/preview"');
    expect(out).toContain('allow="autoplay; fullscreen"');
    expect(out).toContain("Лекция.mp4");
    expect(out).not.toContain(KEY);
  });

  it("give the player every playable track of the folder, in order", async () => {
    use(
      [
        file("ten", ROOT, "audio/mpeg", "10.mp3"),
        file("wma", ROOT, "audio/x-ms-wma", "3.wma"),
        file("vid", ROOT, "video/mp4"),
        file("two", ROOT, "audio/mpeg", "2.mp3"),
      ],
      1,
    );
    const { props } = (await open(AudioPage, "ten")) as ReactElement<{
      tracks: unknown;
      start: number;
      apiKey: string;
    }>;
    expect(props.tracks).toEqual([
      { id: "two", name: "2.mp3" },
      { id: "ten", name: "10.mp3" },
    ]);
    expect(props.start).toBe(1);
    expect(props.apiKey).toBe(KEY);
  });

  it("show a list, previous and next, and no download", async () => {
    const out = await html(open(AudioPage, "one"));
    expect(out).toContain('controlsList="nodownload"');
    expect(out).toContain("1.mp3");
    expect(out).toContain("10.mp3");
    expect(out).toContain('aria-label="Предишен запис"');
    expect(out).toContain('aria-label="Следващ запис"');
    expect(out).not.toContain("Отвори в Drive");
  });

  it("send a format the browser cannot play to Drive, without the key", async () => {
    const out = await html(open(AudioPage, "wma"));
    expect(out).toContain('href="https://drive.google.com/file/d/wma/view"');
    expect(out).toContain("Отвори в Drive");
    expect(out).not.toContain("<audio");
    expect(out).not.toContain(KEY);
  });
});

it("feeds audio from the Drive API", () => {
  expect(audioUrl("x", "k&")).toBe(
    "https://www.googleapis.com/drive/v3/files/x?alt=media&supportsAllDrives=true&key=k%26",
  );
});

it("finds the next track", () => {
  expect(nextTrack(["a", "b"], "a")).toBe("b");
  expect(nextTrack(["a", "b"], "b")).toBeNull();
  expect(nextTrack(["a", "b"], "z")).toBeNull();
});

describe("deck", () => {
  function deck() {
    const audio = {
      src: "",
      currentTime: 0,
      paused: true,
      load: vi.fn(() => {
        audio.currentTime = 0;
        audio.paused = true;
      }),
      play: vi.fn(async () => {
        audio.paused = false;
      }),
    };
    const seen: [number, boolean][] = [];
    const player = createDeck(audio, ["a", "b"], (id) => `url:${id}`, (index, failed) => {
      seen.push([index, failed]);
    });
    return { audio, player, seen };
  }

  it("loads without playing, then plays the next track when one ends", () => {
    const { audio, player, seen } = deck();
    player.load(0, false);
    expect(audio.src).toBe("url:a");
    expect(audio.play).not.toHaveBeenCalled();
    player.ended();
    // In the same tick: a locked phone allows play() only from the event.
    expect(audio.src).toBe("url:b");
    expect(audio.play).toHaveBeenCalledOnce();
    expect(seen.at(-1)).toEqual([1, false]);
    player.ended();
    expect(audio.src).toBe("url:b");
    expect(audio.play).toHaveBeenCalledOnce();
  });

  it("retries an error once from the same place, then gives up", () => {
    const { audio, player, seen } = deck();
    player.load(0, true);
    audio.currentTime = 42;
    player.error();
    expect(audio.load).toHaveBeenCalledOnce();
    expect(audio.currentTime).toBe(42);
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(seen.at(-1)).toEqual([0, false]);
    player.error();
    expect(audio.load).toHaveBeenCalledOnce();
    expect(seen.at(-1)).toEqual([0, true]);
  });

  it("does not start a paused player on retry, and gives each track its own", () => {
    const { audio, player, seen } = deck();
    player.load(0, false);
    player.error();
    player.error();
    expect(audio.play).not.toHaveBeenCalled();
    player.load(1, false);
    expect(seen.at(-1)).toEqual([1, false]);
    player.error();
    expect(audio.load).toHaveBeenCalledTimes(2);
  });

  it("ignores a place outside the list", () => {
    const { audio, player, seen } = deck();
    player.load(-1, true);
    player.load(2, true);
    expect(audio.src).toBe("");
    expect(seen).toEqual([]);
  });
});
