import { beforeEach, expect, it, vi } from "vitest";
import { add, change } from "@/app/(gallery)/members/actions";
import MembersPage from "@/app/(gallery)/members/page";
import { currentProfile } from "@/lib/member";
import { byPerson } from "@/lib/members";
import { DETAILS, type Detail } from "@/lib/students";

const world = vi.hoisted(() => ({
  user: null as object | null,
  add: vi.fn(async (): Promise<string> => "done"),
  remove: vi.fn(async (): Promise<string> => "done"),
  role: vi.fn(async (): Promise<string> => "done"),
  name: vi.fn(async (): Promise<string> => "done"),
  join: vi.fn(async (): Promise<string> => "same"),
  active: vi.fn(async (): Promise<string> => "done"),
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
  setActive: world.active,
  renameMember: world.name,
  joinMembers: world.join,
  splitMember: async () => "done",
  listMembers: world.list,
  getAuth: () => ({ api: { getSession: async () => world.user && { user: world.user } } }),
}));

const as = (email: string, emailVerified = true) => (world.user = { name: "", email, emailVerified });
function send(email: string) {
  const form = new FormData();
  form.set("email", email);
  return add({ message: "" }, form);
}
function call(name: string) {
  const form = new FormData();
  form.set("email", "user@example.org");
  form.set("what", "name");
  form.set("name", name);
  return change({ message: "" }, form);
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
  world.name.mockClear();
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
    expect(await call("Някой").catch(digest)).toContain(answer);
    for (const what of ["remove", "admin", "stop", "start"]) expect(await press(what).catch(digest)).toContain(answer);
  }
  expect(world.remove).not.toHaveBeenCalled();
  expect(world.role).not.toHaveBeenCalled();
  expect(world.name).not.toHaveBeenCalled();
  expect(world.active).not.toHaveBeenCalled();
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

it("names a person, as it is written, and takes the name away", async () => {
  as("boss@example.org");
  await call("  Радха  Даси ");
  expect(world.name).toHaveBeenLastCalledWith("boss@example.org", "user@example.org", "Радха Даси");
  await call(" ");
  expect(world.name).toHaveBeenLastCalledWith("boss@example.org", "user@example.org", "");
  expect((await call("а".repeat(101))).failed).toBe(true);
  expect(world.name).toHaveBeenCalledTimes(2);
});

it("says why two people of different roles are not joined", async () => {
  as("boss@example.org");
  const form = new FormData();
  form.set("email", "user@example.org");
  form.set("what", "join");
  form.set("other", "boss@example.org");
  expect((await change({ message: "" }, form)).message).toContain("еднаква роля");
  expect(world.join).toHaveBeenCalledWith("boss@example.org", "user@example.org", "boss@example.org");
});

it("stops and gives back someone's access", async () => {
  as("boss@example.org");
  await press("stop");
  expect(world.active).toHaveBeenLastCalledWith("boss@example.org", "user@example.org", false);
  await press("start");
  expect(world.active).toHaveBeenLastCalledWith("boss@example.org", "user@example.org", true);
  expect(world.remove).not.toHaveBeenCalled();
});

it("lists each person once, admins first, then by the alphabet", () => {
  const row = (email: string, name: string | null = null, admin = false, person = email) => ({ ...Object.fromEntries(DETAILS.map((field) => [field, null])) as Record<Detail, null>, email, name, admin, person, active: true, photo: false });
  const people = byPerson([
    row("zed@x.org"),
    row("b@x.org", "Яна", false, "yana"),
    row("c@x.org", "анна"),
    row("y@x.org", "Явор", true),
    row("abe@x.org"),
    row("a@x.org", "Яна", false, "yana"),
    row("d@x.org", null, true),
  ]);
  expect(people.map(({ name, emails }) => name ?? emails[0])).toEqual([
    "Явор", "d@x.org", "анна", "Яна", "abe@x.org", "zed@x.org",
  ]);
  expect(people[3].emails).toEqual(["a@x.org", "b@x.org"]);
});
