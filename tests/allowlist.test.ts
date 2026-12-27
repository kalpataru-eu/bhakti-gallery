import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAllowlist } from "@/lib/allowlist";
import { memoryKV } from "@/lib/kv";

function setup(initial: string[], kv = memoryKV()) {
  const sheet = { rows: initial, broken: false };
  const readRows = vi.fn(async () => {
    if (sheet.broken) throw new Error("sheet unavailable");
    return sheet.rows;
  });
  const clock = { t: 1_000_000 };
  const list = createAllowlist({ readRows, kv, now: () => clock.t });
  return { list, sheet, readRows, clock, kv };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("createAllowlist", () => {
  it("matches ignoring case and spaces", async () => {
    const { list } = setup(["  Ivan@ABV.bg "]);
    expect(await list.isAllowed("ivan@abv.bg")).toBe(true);
    expect(await list.isAllowed(" IVAN@abv.BG")).toBe(true);
  });

  it("ignores header and blank rows", async () => {
    const { list } = setup(["email", "", "a@b.bg"]);
    expect(await list.isAllowed("email")).toBe(false);
    expect(await list.isAllowed("")).toBe(false);
    expect(await list.isAllowed("a@b.bg")).toBe(true);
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
});
