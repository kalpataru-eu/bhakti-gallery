import { inspect } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAllowlist } from "@/lib/allowlist";
import { memoryKV, upstashKV } from "@/lib/kv";

const storeKey = "members:test";
const people = (emails: string[], admin = false) => emails.map((email) => ({ email, admin }));

function setup(initial: string[], kv = memoryKV()) {
  const sheet = { rows: initial, broken: false };
  const readRows = vi.fn(async () => {
    if (sheet.broken) throw new Error("sheet unavailable");
    return people(sheet.rows);
  });
  const clock = { t: 1_000_000 };
  const list = createAllowlist({ read: readRows, kv, storeKey, now: () => clock.t });
  return { list, sheet, readRows, clock, kv };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function stubUpstash(fetch: (url: string, init: RequestInit) => Promise<Response>) {
  vi.stubEnv("KV_REST_API_URL", "https://kv.example.test");
  vi.stubEnv("KV_REST_API_TOKEN", "test-token");
  vi.stubGlobal("fetch", vi.fn(fetch));
}

describe("createAllowlist", () => {
  it("matches ignoring case and spaces", async () => {
    const { list } = setup(["ivan@abv.bg"]);
    expect(await list.isAllowed("ivan@abv.bg")).toBe(true);
    expect(await list.isAllowed(" IVAN@abv.BG")).toBe(true);
    expect(await list.isAllowed("")).toBe(false);
  });

  it("knows the admins, from the stored copy too", async () => {
    const kv = memoryKV();
    const read = vi.fn(async () => [...people(["boss@b.bg"], true), ...people(["a@b.bg"])]);
    const down = async () => {
      throw new Error("down");
    };
    for (const list of [createAllowlist({ read, kv, storeKey }), createAllowlist({ read: down, kv, storeKey })]) {
      expect(await list.isAdmin("Boss@b.bg")).toBe(true);
      expect(await list.isAdmin("a@b.bg")).toBe(false);
      expect(await list.isAdmin("stranger@b.bg")).toBe(false);
    }
    const other = createAllowlist({ read: down, kv, storeKey: "another" });
    expect(await other.isAllowed("a@b.bg")).toBe(false);
  });

  it("rereads at once after a change", async () => {
    const { list, sheet } = setup(["a@b.bg"]);
    await list.isAllowed("a@b.bg");
    sheet.rows = [];
    list.forget();
    expect(await list.isAllowed("a@b.bg")).toBe(false);
  });

  it("rereads after 5 minutes", async () => {
    const { list, sheet, clock } = setup(["a@b.bg"]);
    expect(await list.isAllowed("a@b.bg")).toBe(true);
    sheet.rows = ["c@d.bg"];
    clock.t += 301_000;
    expect(await list.isAllowed("a@b.bg")).toBe(false);
  });

  it("does not reread before 5 minutes", async () => {
    const { list, readRows, clock } = setup(["a@b.bg"]);
    await list.isAllowed("a@b.bg");
    clock.t += 299_000;
    await list.isAllowed("a@b.bg");
    expect(readRows).toHaveBeenCalledTimes(1);
  });

  it("uses the stored copy when the read fails", async () => {
    const first = setup(["a@b.bg"]);
    await first.list.isAllowed("a@b.bg");
    const second = setup([], first.kv);
    second.sheet.broken = true;
    expect(await second.list.isAllowed("a@b.bg")).toBe(true);
  });

  it("lets nobody in with no copy", async () => {
    const { list, sheet } = setup(["a@b.bg"]);
    sheet.broken = true;
    expect(await list.isAllowed("a@b.bg")).toBe(false);
  });

  it("tries again at once when there was no copy at all", async () => {
    const { list, sheet } = setup(["a@b.bg"]);
    sheet.broken = true;
    await list.isAllowed("a@b.bg");
    sheet.broken = false;
    expect(await list.isAllowed("a@b.bg")).toBe(true);
  });

  it("an empty sheet locks everyone out", async () => {
    const { list, sheet, clock, kv } = setup(["a@b.bg"]);
    await list.isAllowed("a@b.bg");
    sheet.rows = [];
    clock.t += 301_000;
    expect(await list.isAllowed("a@b.bg")).toBe(false);
    const second = setup([], kv);
    second.sheet.broken = true;
    expect(await second.list.isAllowed("a@b.bg")).toBe(false);
  });

  it("uses a fresh read even when the copy cannot be stored", async () => {
    const kv = memoryKV();
    kv.set = async () => {
      throw new Error("kv down");
    };
    const { list } = setup(["a@b.bg"], kv);
    expect(await list.isAllowed("a@b.bg")).toBe(true);
  });

  it("keeps its own copy when both the sheet and the store fail", async () => {
    const { list, sheet, clock, kv } = setup(["a@b.bg"]);
    await list.isAllowed("a@b.bg");
    sheet.broken = true;
    kv.get = async () => {
      throw new Error("kv down");
    };
    clock.t += 301_000;
    expect(await list.isAllowed("a@b.bg")).toBe(true);
  });

  it("does not re-admit a removed email from an older stored copy", async () => {
    const { list, sheet, clock, kv } = setup(["x@b.bg", "a@b.bg"]);
    await list.isAllowed("x@b.bg");
    kv.set = async () => {
      throw new Error("kv down");
    };
    sheet.rows = ["a@b.bg"];
    clock.t += 301_000;
    expect(await list.isAllowed("x@b.bg")).toBe(false);
    sheet.broken = true;
    clock.t += 301_000;
    expect(await list.isAllowed("x@b.bg")).toBe(false);
    expect(await list.isAllowed("a@b.bg")).toBe(true);
  });

  it("takes a stored copy that is newer than its own", async () => {
    const first = setup(["x@b.bg"]);
    await first.list.isAllowed("x@b.bg");
    const second = setup([], first.kv);
    second.clock.t = first.clock.t + 60_000;
    await second.list.isAllowed("x@b.bg");
    first.sheet.broken = true;
    first.clock.t += 301_000;
    expect(await first.list.isAllowed("x@b.bg")).toBe(false);
  });

  it("shares one sheet read between concurrent checks", async () => {
    const reads: ((rows: ReturnType<typeof people>) => void)[] = [];
    const readRows = vi.fn(() => new Promise<ReturnType<typeof people>>((r) => reads.push(r)));
    const list = createAllowlist({ read: readRows, kv: memoryKV(), storeKey });
    const both = Promise.all([
      list.isAllowed("a@b.bg"),
      list.isAllowed("c@d.bg"),
    ]);
    reads.forEach((resolve) => resolve(people(["a@b.bg"])));
    expect(await both).toEqual([true, false]);
    expect(readRows).toHaveBeenCalledTimes(1);
  });

  it("never logs the listed emails when the store fails", async () => {
    stubUpstash(async () =>
      Response.json({ error: "ERR store refused" }, { status: 400 }),
    );
    const { list } = setup(["secret@b.bg"], upstashKV());
    expect(await list.isAllowed("secret@b.bg")).toBe(true);
    const logged = vi.mocked(console.error).mock.calls;
    expect(logged.length).toBeGreaterThan(0);
    expect(inspect(logged, { depth: 10 })).not.toContain("secret@b.bg");
  });

  it("gives up on a store that never answers", async () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const spy = vi
      .spyOn(AbortSignal, "timeout")
      .mockImplementation(() => timeout(20));
    stubUpstash(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );
    const { list } = setup(["a@b.bg"], upstashKV());
    expect(await list.isAllowed("a@b.bg")).toBe(true);
    expect(spy).toHaveBeenCalledWith(3_000);
  }, 2_000);
});
