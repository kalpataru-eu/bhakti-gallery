import { beforeEach, expect, it, vi } from "vitest";
import { add, change } from "@/app/(gallery)/members/actions";
import MembersPage from "@/app/(gallery)/members/page";
import { currentProfile } from "@/lib/member";

const world = vi.hoisted(() => ({
  user: null as object | null,
  add: vi.fn(async (): Promise<string> => "done"),
  remove: vi.fn(async (): Promise<string> => "done"),
  role: vi.fn(async (): Promise<string> => "done"),
  list: vi.fn(async () => []),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({
  isAllowed: async (email: string) => email.endsWith("@example.org"),
  isAdmin: async (email: string) => email === "boss@example.org",
  addMember: world.add,
  removeMember: world.remove,
  setRole: world.role,
  listMembers: world.list,
  getAuth: () => ({ api: { getSession: async () => world.user && { user: world.user } } }),
}));

const as = (email: string, emailVerified = true) => (world.user = { name: "", email, emailVerified });
function send(email: string) {
  const form = new FormData();
  form.set("email", email);
  return add({ message: "" }, form);
}
function press(what: string) {
  const form = new FormData();
  form.set("email", "user@example.org");
  form.set("what", what);
  return change({ message: "" }, form);
}

beforeEach(() => {
  world.user = null;
  world.add.mockReset().mockResolvedValue("done");
  world.remove.mockClear();
  world.role.mockClear();
  world.list.mockClear();
});

it("is closed to everyone but an admin", async () => {
  const digest = (error: unknown) => (error as { digest: string }).digest;
  for (const [enter, answer] of [
    [() => {}, "/signin"],
    [() => as("stranger@example.com"), "/denied"],
    [() => as("boss@example.org", false), "/denied"],
    [() => as("user@example.org"), "404"],
  ] as const) {
    enter();
    expect(await send("new@example.org").catch(digest)).toContain(answer);
    expect(await MembersPage().catch(digest)).toContain(answer);
    for (const what of ["remove", "admin"]) expect(await press(what).catch(digest)).toContain(answer);
  }
  expect(world.remove).not.toHaveBeenCalled();
  expect(world.role).not.toHaveBeenCalled();
  expect(world.add).not.toHaveBeenCalled();
  expect(world.list).not.toHaveBeenCalled();
});

it("adds a tidy address for an admin", async () => {
  as("boss@example.org");
  expect((await send("  New.One@Example.ORG ")).failed).toBeUndefined();
  expect(world.add).toHaveBeenCalledWith("boss@example.org", "new.one@example.org");
  await MembersPage();
  expect(world.list).toHaveBeenCalled();
});

it("refuses what is not an address", async () => {
  as("boss@example.org");
  for (const bad of ["", "a", "a@b", "a b@c.bg", "=x@c.bg", "a@c.bg,d@e.bg", "\u0430@c.bg"]) {
    expect((await send(bad)).failed).toBe(true);
  }
  expect(world.add).not.toHaveBeenCalled();
});

it("says so when the sheet refuses, without logging the address", async () => {
  as("boss@example.org");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  world.add.mockRejectedValue(new Error("no: new@example.org"));
  expect(await send("new@example.org")).toMatchObject({ failed: true, email: "new@example.org" });
  expect(JSON.stringify(log.mock.calls)).not.toContain("new@example.org");
  log.mockRestore();
});

it("shows the link to admins only", async () => {
  as("boss@example.org");
  expect((await currentProfile())?.admin).toBe(true);
  as("user@example.org");
  expect((await currentProfile())?.admin).toBe(false);
});

it("changes a role or removes, and nothing else", async () => {
  as("boss@example.org");
  await press("admin");
  expect(world.role).toHaveBeenCalledWith("boss@example.org", "user@example.org", "admin");
  await press("remove");
  expect(world.remove).toHaveBeenCalledWith("boss@example.org", "user@example.org");
  expect((await press("drop")).failed).toBe(true);
  expect(world.role).toHaveBeenCalledTimes(1);
  expect(world.remove).toHaveBeenCalledTimes(1);
});
