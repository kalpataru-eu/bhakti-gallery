import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/me/photo/route";

const world = vi.hoisted(() => ({ member: 401 as number | { email: string }, asked: [] as string[], photo: null as Buffer | null }));
vi.mock("@/lib/member", () => ({ checkMember: async () => world.member }));
vi.mock("@/lib/auth", () => ({
  ownPhoto: async (email: string) => {
    world.asked.push(email);
    return world.photo;
  },
}));

const ask = () => GET(new Request("https://x.example/api/me/photo?email=other@example.org"));
beforeEach(() => Object.assign(world, { member: 401, asked: [], photo: null }));

it("gives nothing without a membership", async () => {
  for (const status of [401, 403]) {
    world.member = status;
    expect((await ask()).status).toBe(status);
  }
  expect(world.asked).toEqual([]);
});

it("gives the member's own photo only", async () => {
  world.member = { email: "me@example.org" };
  expect((await ask()).status).toBe(404);
  world.photo = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const answer = await ask();
  expect(answer.status).toBe(200);
  expect(answer.headers.get("content-type")).toBe("image/jpeg");
  expect(new Set(world.asked)).toEqual(new Set(["me@example.org"]));
});
