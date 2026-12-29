import { beforeEach, expect, it, vi } from "vitest";
import StatisticsPage from "@/app/(gallery)/statistics/page";
import { POST } from "@/app/api/pulse/route";
import { spent, when } from "@/lib/statistics";

const world = vi.hoisted(() => ({ member: { email: "Me@example.org" } as unknown, query: vi.fn() }));
vi.mock("@/lib/member", () => ({
  checkMember: async () => world.member,
  requireAdmin: async () => {
    throw new Error("not found");
  },
}));
vi.mock("@/lib/db", () => ({ query: world.query }));
vi.mock("@/lib/catalog", () => ({ getCatalog: async () => ({ folders: [], files: [{ id: "vid", kind: "video" }] }) }));

const post = (body: unknown, type = "application/json") =>
  POST(new Request("http://localhost/api/pulse", { method: "POST", headers: { "content-type": type }, body: JSON.stringify(body) }));

beforeEach(() => {
  world.member = { email: "Me@example.org" };
  world.query.mockReset().mockResolvedValue([]);
});

it("shows nothing to who is no admin", async () => {
  await expect(StatisticsPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("not found");
  expect(world.query).not.toHaveBeenCalled();
});

it("refuses strangers and nonsense", async () => {
  world.member = 403;
  expect((await post({ seconds: 5 })).status).toBe(403);
  world.member = { email: "Me@example.org" };
  expect((await post({ seconds: 5 }, "text/plain")).status).toBe(415);
  for (const body of [null, {}, { seconds: -1 }, { seconds: 1.5 }, { seconds: 1, viewed: "vid" }]) {
    expect((await post(body)).status).toBe(400);
  }
  expect(world.query).not.toHaveBeenCalled();
});

it("counts the time with the member and the views without them", async () => {
  expect((await post({ seconds: 99999, viewed: ["vid", "vid", "secret"] })).status).toBe(204);
  expect(world.query.mock.calls.map(([, values]) => values)).toEqual([["me@example.org", 600], [["vid"]]]);
  await post({ seconds: 0 });
  expect(world.query).toHaveBeenCalledTimes(3);
});

it("says how long and when", () => {
  expect([10, 1500, 7200, 12000].map(spent)).toEqual(["под 1 мин", "25 мин", "2 ч", "3 ч 20 мин"]);
  const now = new Date("2026-12-29T18:00:00Z");
  expect(when(new Date("2026-12-29T13:40:00Z"), now)).toBe("днес, 15:40");
  expect(when(new Date("2026-12-28T07:05:00Z"), now)).toBe("вчера, 09:05");
  expect(when(new Date("2026-12-01T07:05:00Z"), now)).toMatch(/^1 декември 2026.*, 09:05$/);
});
