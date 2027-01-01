import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/progress/route";
import { createDeck, type DeckAudio } from "@/lib/player";
import { isDone, isLong, leftText, placesOf } from "@/lib/progress";

const world = vi.hoisted(() => ({ member: { email: "Me@example.org" } as unknown, query: vi.fn(), length: 1000 as number | null }));
vi.mock("@/lib/member", () => ({ checkMember: async () => world.member }));
vi.mock("@/lib/db", () => ({ query: world.query }));
vi.mock("@/lib/drive/client", () => ({ videoLength: async () => world.length }));
vi.mock("@/lib/catalog", () => ({
  getCatalog: async () => ({
    folders: [],
    files: [
      { id: "vid", kind: "video" },
      { id: "clip", kind: "video" },
      { id: "talk", kind: "audio" },
      { id: "pic", kind: "photo" },
    ],
  }),
}));

const post = (body: unknown, type = "application/json") =>
  POST(new Request("http://localhost/api/progress", { method: "POST", headers: { "content-type": type }, body: JSON.stringify(body) }));
const ran = () => world.query.mock.calls.map(([sql]) => String(sql).trim().split(" ")[0]);

beforeEach(() => {
  world.member = { email: "Me@example.org" };
  world.length = 1000;
  world.query.mockReset().mockResolvedValue([]);
});

it("refuses strangers, other sites' forms and nonsense", async () => {
  world.member = 401;
  expect((await post({ file: "vid", seconds: 100 })).status).toBe(401);
  world.member = { email: "Me@example.org" };
  expect((await post({ file: "vid", seconds: 100 }, "text/plain")).status).toBe(415);
  for (const seconds of [-1, 1.5, "5", null, 1e9]) expect((await post({ file: "vid", seconds })).status).toBe(400);
  expect((await post({ file: "secret", seconds: 100 })).status).toBe(404);
  expect((await post({ file: "pic", seconds: 100 })).status).toBe(404);
  expect(world.query).not.toHaveBeenCalled();
});

it("keeps the place, and lets go of what is finished", async () => {
  await post({ file: "vid", seconds: 100, length: 5 });
  expect(world.query.mock.calls[0][1]).toEqual(["me@example.org", "vid", 100, 1000]);
  await post({ file: "vid", seconds: 960 });
  await post({ file: "talk", seconds: 0 });
  expect(ran()).toEqual(["insert", "delete", "delete"]);
  expect(world.query.mock.calls[1][0]).toContain("progress.owner in (");
});

it("leaves out short clips and songs", async () => {
  world.length = 90;
  await post({ file: "clip", seconds: 70 });
  await post({ file: "talk", seconds: 70, length: 300 });
  expect(world.query).not.toHaveBeenCalled();
  expect(isLong("audio", 3600)).toBe(true);
  expect(isDone(100, null)).toBe(false);
});

it("says what is left", () => {
  expect(leftText({ file: "a", seconds: 600, length: 1320 })).toBe("остават 12 мин");
  expect(leftText({ file: "a", seconds: 60, length: 7260 })).toBe("остават 2 ч");
  expect(leftText({ file: "a", seconds: 600, length: null })).toBe("гледано 10 мин");
  expect(placesOf([{ file: "a", seconds: 5, length: null }, { file: "b", seconds: 6, length: null }], ["b"])).toEqual({ b: 6 });
});

it("starts a recording where it was left, and after an error too", () => {
  const audio: DeckAudio = { src: "", currentTime: 0, paused: true, readyState: 0, load() {}, play: async () => {} };
  const deck = createDeck(audio, ["a", "b"], (id) => id, () => {}, (id) => (id === "a" ? 300 : undefined));
  deck.load(0, false);
  deck.error();
  deck.loaded();
  expect(audio.currentTime).toBe(300);
  audio.currentTime = 0;
  deck.load(1, false);
  deck.loaded();
  expect(audio.currentTime).toBe(0);
});
