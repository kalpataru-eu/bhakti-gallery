import { beforeEach, expect, it, vi } from "vitest";
import { currentProfile } from "@/lib/member";

const world = vi.hoisted(() => ({ user: null as object | null, admin: false }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth", () => ({
  isAllowed: async () => true,
  isAdmin: async () => world.admin,
  getAuth: () => ({ api: { getSession: async () => world.user && { user: world.user } } }),
}));

const email = "listed@example.org";
beforeEach(() => {
  world.user = null;
});

it("has no profile without a session", async () => {
  expect(await currentProfile()).toBeNull();
});

it("shows Google's picture and no other site's", async () => {
  const image = "https://lh3.googleusercontent.com/a/x=s96-c";
  world.user = { name: "Listed", email, image, emailVerified: true };
  expect(await currentProfile()).toEqual({ name: "Listed", email, image, admin: false });
  for (const other of ["https://evil.example/x.googleusercontent.com/", "http://lh3.googleusercontent.com/a", null]) {
    world.user = { name: "Listed", email, image: other };
    expect((await currentProfile())?.image).toBeUndefined();
  }
});

it("calls a member without a name by the address", async () => {
  world.user = { name: "", email };
  expect((await currentProfile())?.name).toBe(email);
});
