import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AudioPage from "@/app/(gallery)/a/[id]/page";
import VideoPage from "@/app/(gallery)/v/[id]/page";
import { createLibrary } from "@/lib/drive/library";
import type { DriveApi, RawFile } from "@/lib/drive/types";
import { audioUrl, clock, createDeck, nextTrack } from "@/lib/player";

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

const open = (page: typeof AudioPage, id: string, f?: string) =>
  page({ params: Promise.resolve({ id }), searchParams: Promise.resolve({ f }) });
const queue = async (id: string, f?: string) => {
  const { props } = (await open(AudioPage, id, f)) as ReactElement<{
    tracks: { id: string; name: string }[];
    start: number;
  }>;
  return { names: props.tracks.map((t) => t.name), start: props.start };
};
const shortcut = (id: string, parent: string, target: string, name: string): RawFile => ({
  ...file(id, parent, "application/vnd.google-apps.shortcut", name),
  shortcutDetails: { targetId: target },
});
const html = async (page: Promise<ReactElement>) =>
  renderToStaticMarkup(createElement("main", null, await page));

beforeEach(() => {
  world.calls = [];
  world.member = true;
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

  it("embed Drive's preview for a video", async () => {
    const out = await html(open(VideoPage, "vid"));
    expect(out).toContain('src="https://drive.google.com/file/d/vid/preview?autoplay=1"');
    expect(out).toContain('allow="autoplay; fullscreen"');
    expect(out).toContain("Лекция.mp4");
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
    }>;
    expect(props.tracks).toEqual([
      { id: "two", name: "2.mp3" },
      { id: "ten", name: "10.mp3" },
    ]);
    expect(props.start).toBe(1);
  });

  it("play on through the folder the listener came from", async () => {
    use(
      [
        file("y2019", ROOT, FOLDER),
        file("y2020", ROOT, FOLDER),
        file("list", ROOT, FOLDER),
        file("a", "y2019", "audio/mpeg", "a.mp3"),
        file("a2", "y2019", "audio/mpeg", "a2.mp3"),
        file("b", "y2020", "audio/mpeg", "b.mp3"),
        file("other", ROOT, FOLDER),
        file("private", "top", FOLDER),
        shortcut("s1", "list", "b", "1 first.mp3"),
        shortcut("s2", "list", "a", "2 second.mp3"),
        shortcut("s3", "private", "a", "secret name.mp3"),
        shortcut("s4", "private", "b", "secret too.mp3"),
      ],
      1,
    );
    expect(await queue("a", "list")).toEqual({
      names: ["1 first.mp3", "2 second.mp3"],
      start: 1,
    });
    // A folder outside the root, without the track, unknown or no folder at all.
    for (const f of ["private", "other", "missing", "bad id!", "b", undefined]) {
      expect(await queue("a", f)).toEqual({ names: ["a.mp3", "a2.mp3"], start: 0 });
    }
  });

  it("show the list, its folder and no browser's player", async () => {
    const out = await html(open(AudioPage, "one"));
    expect(out).not.toContain("<audio");
    expect(out).toContain("<h2>Public</h2>");
    expect(out).toContain("1.mp3");
    expect(out).toContain("10.mp3");
    expect(out).not.toContain("Отвори в Drive");
  });

  it("send a format the browser cannot play to Drive", async () => {
    const out = await html(open(AudioPage, "wma"));
    expect(out).toContain('href="https://drive.google.com/file/d/wma/view"');
    expect(out).toContain("Отвори в Drive");
    expect(out).not.toContain("<audio");
  });
});

it("feeds audio from the gallery's own route", () => {
  expect(audioUrl("a_b-1")).toBe("/api/audio/a_b-1");
  expect(audioUrl("x/?")).toBe("/api/audio/x%2F%3F");
});

it("writes a time as a clock does", () => {
  expect(clock(3)).toBe("0:03");
  expect(clock(5912.9)).toBe("1:38:32");
  expect(clock(NaN)).toBe("0:00");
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
      readyState: 0,
      load: vi.fn(() => {
        audio.currentTime = 0;
        audio.paused = true;
      }),
      play: vi.fn(async () => {
        audio.paused = false;
      }),
    };
    /** Playback reaching `seconds`, as a `timeupdate` reports it. */
    const reach = (seconds: number) => {
      audio.currentTime = seconds;
      player.progressed();
    };
    const seen: [number, boolean][] = [];
    const player = createDeck(audio, ["a", "b"], (id) => `url:${id}`, (index, failed) => {
      seen.push([index, failed]);
    });
    return { audio, player, seen, reach };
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
    expect(audio.play).toHaveBeenCalledTimes(2);
    // Not before the length is known.
    expect(audio.currentTime).toBe(0);
    player.loaded();
    expect(audio.currentTime).toBe(42);
    audio.currentTime = 43;
    player.loaded();
    expect(audio.currentTime).toBe(43);
    expect(seen.at(-1)).toEqual([0, false]);
    player.error();
    expect(audio.load).toHaveBeenCalledOnce();
    expect(seen.at(-1)).toEqual([0, true]);
  });

  it("earns a new retry once playback has moved on", () => {
    const { audio, player, seen, reach } = deck();
    player.load(0, true);
    reach(42);
    player.error();
    player.loaded();
    reach(600);
    player.error();
    expect(audio.load).toHaveBeenCalledTimes(2);
    expect(seen.at(-1)).toEqual([0, false]);
  });

  it("does not retry for ever at a broken spot", () => {
    const { audio, player, seen, reach } = deck();
    player.load(0, true);
    reach(42);
    player.error();
    player.loaded();
    reach(42.5);
    player.error();
    expect(audio.load).toHaveBeenCalledOnce();
    expect(seen.at(-1)).toEqual([0, true]);
  });

  it("does not carry a lost position over to another track", () => {
    const { audio, player } = deck();
    player.load(0, true);
    audio.currentTime = 42;
    player.error();
    player.load(1, true);
    audio.currentTime = 0;
    player.loaded();
    expect(audio.currentTime).toBe(0);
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

  it("asks for a stuck file anew, from where it stopped", () => {
    const { audio, player } = deck();
    player.load(0, true);
    audio.currentTime = 70;
    audio.src = "gone";
    player.again();
    expect(audio.src).not.toBe("gone");
    player.loaded();
    expect(audio.currentTime).toBe(70);
    expect(audio.paused).toBe(false);
  });
});
