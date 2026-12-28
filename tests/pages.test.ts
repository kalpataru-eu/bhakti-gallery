import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import FolderPage from "@/app/(gallery)/f/[id]/page";
import RootPage from "@/app/(gallery)/page";
import { swipeStep } from "@/components/PhotoViewer";
import { createLibrary } from "@/lib/drive/library";
import { createTypeIndex } from "@/lib/drive/type-index";
import { thumbUrl, type DriveApi, type RawFile } from "@/lib/drive/types";
import { memoryKV } from "@/lib/kv";

const world = vi.hoisted(() => ({
  typeIndex: undefined as unknown,
  later: [] as (() => Promise<void>)[],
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
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => world.later.push(task),
}));
vi.mock("@/lib/drive/client", async (original) => ({
  ...(await original<typeof import("@/lib/drive/client")>()),
  getLibrary: () => {
    world.calls.push("library");
    return world.library;
  },
  getTypeIndex: () => world.typeIndex,
}));

const ROOT = "11UtL96J_VNquozEXiqGXbsvCG5dSN-QY";
const FOLDER = "application/vnd.google-apps.folder";
const NOT_FOUND = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };

const file = (id: string, parent: string, mimeType: string, name = id): RawFile => ({
  id,
  name,
  mimeType,
  parents: [parent],
});

function use(files: RawFile[], next?: string) {
  const all = [file(ROOT, "top", FOLDER, "Public"), ...files];
  const list = vi.fn(async (folderId: string, pageToken?: string) => ({
    files: all.filter((f) => f.parents?.includes(folderId)),
    nextPageToken: pageToken ? undefined : next,
  }));
  const api: DriveApi = {
    get: async (id) => all.find((f) => f.id === id) ?? null,
    list,
  };
  world.library = createLibrary(api, ROOT);
  world.typeIndex = createTypeIndex(memoryKV(), async () => all, ROOT);
  world.later = [];
  return list;
}

const folder = (id: string, page?: string) =>
  FolderPage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve({ page }),
  });
const root = (page?: string) => RootPage({ searchParams: Promise.resolve({ page }) });
const html = async (page: Promise<ReactElement>) =>
  renderToStaticMarkup(createElement("main", null, await page));

beforeEach(() => {
  world.calls = [];
  world.member = true;
  use([]);
});

it("builds a thumbnail address", () => {
  expect(thumbUrl("x", 400)).toBe("https://drive.google.com/thumbnail?id=x&sz=w400");
});

describe("folder pages", () => {
  it("check the member before touching the library", async () => {
    await root();
    expect(world.calls).toEqual(["member", "library"]);
    world.calls = [];
    await folder(ROOT);
    expect(world.calls).toEqual(["member", "library"]);
  });

  it("do nothing for a stranger", async () => {
    world.member = false;
    await expect(folder(ROOT)).rejects.toThrow("redirected");
    await expect(root()).rejects.toThrow("redirected");
    expect(world.calls).toEqual(["member", "member"]);
  });

  it("answer 404 for an unknown or outside id, and for a file", async () => {
    use([
      file("private", "top", FOLDER, "Private"),
      file("pic", ROOT, "image/jpeg"),
    ]);
    for (const id of ["missing", "private", "pic", "bad id!"]) {
      await expect(folder(id)).rejects.toMatchObject(NOT_FOUND);
    }
  });

  it("show folders, photos, players and Drive links", async () => {
    use([
      file("sub", ROOT, FOLDER, "Киртан"),
      file("pic", ROOT, "image/jpeg", "a.jpg"),
      file("vid", ROOT, "video/mp4", "b.mp4"),
      file("aud", ROOT, "audio/mpeg", "c.mp3"),
      file("wma", ROOT, "audio/x-ms-wma", "d.wma"),
    ]);
    const out = await html(root());
    expect(out).toContain('href="/f/sub"');
    expect(out).toContain("Киртан");
    expect(out).toContain(`src="${thumbUrl("pic", 400).replace("&", "&amp;")}"`);
    expect(out).toContain('href="/v/vid"');
    expect(out).toContain(`href="/a/aud?f=${ROOT}"`);
    expect(out).toContain('href="https://drive.google.com/file/d/wma/view"');
    expect(out).toContain("Отвори в Drive");
    expect(out).not.toContain('href="/a/wma"');
    expect(out).not.toContain("Тук още няма файлове.");
  });

  it("show breadcrumbs back to the start", async () => {
    use([file("sub", ROOT, FOLDER, "2019"), file("deep", "sub", FOLDER, "Май")]);
    const out = await html(folder("deep"));
    expect(out).toMatch(/href="\/"[^>]*>Начало</);
    expect(out).toMatch(/href="\/f\/sub"[^>]*>2019</);
    expect(out).toMatch(/<h1[^>]*>Май</);
    expect(out).not.toContain("Public");
  });

  it("say so when a folder is empty", async () => {
    const out = await html(root());
    expect(out).toContain("Тук още няма файлове.");
    expect(out).not.toContain("Още</a>");
  });

  it("offer the next page, even from an empty one", async () => {
    use([], "t+2/=");
    const out = await html(root());
    expect(out).toContain('href="/?page=t%2B2%2F%3D"');
    expect(out).toContain("Още</a>");
    expect(out).not.toContain("Тук още няма файлове.");

    use([file("sub", ROOT, FOLDER)], "two");
    expect(await html(folder("sub"))).toContain('href="/f/sub?page=two"');
  });

  it("pass the page token to Drive, ignoring a repeated one", async () => {
    const list = use([file("sub", ROOT, FOLDER)]);
    await folder("sub", "two");
    expect(list).toHaveBeenLastCalledWith("sub", "two");
    await RootPage({ searchParams: Promise.resolve({ page: ["a", "b"] }) });
    expect(list).toHaveBeenLastCalledWith(ROOT, undefined);
  });
});

describe("type filter", () => {
  const files = [
    file("talks", ROOT, FOLDER),
    file("day", "talks", FOLDER),
    file("pictures", "talks", FOLDER),
    file("talk", "day", "audio/mpeg"),
    file("own", "talks", "audio/mpeg"),
    file("clip", "talks", "video/mp4"),
    file("pic", "pictures", "image/jpeg"),
    file("snap", "talks", "image/jpeg"),
  ];
  const view = (type?: string | string[]) =>
    html(FolderPage({ params: Promise.resolve({ id: "talks" }), searchParams: Promise.resolve({ type }) }));

  it("shows all folders with a note, and builds the index after the response", async () => {
    use(files);
    const before = await view("audio");
    expect(before).toContain("още се подготвя");
    expect(before).toContain('href="/f/pictures?type=audio"');
    expect(before).not.toContain("sz=w400");

    expect(world.later).toHaveLength(1);
    await world.later[0]();
    const built = await view("audio");
    expect(world.later).toHaveLength(1);
    expect(built).not.toContain("още се подготвя");
    expect(built).not.toContain("/f/pictures");
    expect(built).toContain('href="/f/day?type=audio"');
    expect(built).toContain('href="/a/own?f=talks&amp;type=audio"');
  });

  it("stays on every way out of the folder", async () => {
    use(files);
    const out = await view("video");
    const links = [...out.matchAll(/href="([^"]+)"/g)].map(([, to]) => to);
    expect(links).toContain("/all?type=video");
    expect(links).toContain("/v/clip?type=video");
    expect(links.filter((to) => !to.endsWith("type=video"))).toEqual([]);
  });

  it("is not offered a second time above the folder", async () => {
    use(files);
    expect(await view()).not.toContain("?type=");
  });

  it("points to the whole archive where there is none of the type", async () => {
    use([file("empty", ROOT, FOLDER)]);
    const out = await html(
      FolderPage({ params: Promise.resolve({ id: "empty" }), searchParams: Promise.resolve({ type: "photo" }) }),
    );
    expect(out).toContain("Тук няма снимки.");
    expect(out).toContain('href="/all?type=photo"');
  });

  it("leads from the start page to the type's own view", async () => {
    const page = RootPage({ searchParams: Promise.resolve({ type: "photo" }) });
    await expect(page).rejects.toMatchObject({ digest: expect.stringContaining("/all?type=photo") });
  });

  it("leaves everything as it was without a known type", async () => {
    for (const type of [undefined, "pdf", ["audio", "video"]]) {
      use(files, "two");
      const out = await view(type);
      expect(out).toContain('href="/f/pictures"');
      expect(out).toContain("Още</a>");
      expect(world.later).toEqual([]);
    }
  });
});

describe("swipe", () => {
  it("moves on a mostly horizontal drag only", () => {
    expect(swipeStep(-80, 10)).toBe(1);
    expect(swipeStep(80, -10)).toBe(-1);
    expect(swipeStep(20, 0)).toBe(0);
    expect(swipeStep(60, 90)).toBe(0);
  });
});
