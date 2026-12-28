import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Query } from "@/lib/db";
import type { Catalog } from "@/lib/drive/catalog";
import { createFileList } from "@/lib/file-list";

const HOUR = 60 * 60 * 1000;
const empty = (builtAt: number): Catalog => ({
  builtAt,
  folders: [],
  files: [],
  kinds: { photo: [], video: [], audio: [] },
});

/** Answers the module's three questions as the table would. */
function table() {
  const row = { format: 0, builtAt: 0, body: null as Buffer | null, claimedUntil: 0 };
  const state = { row, down: false, asked: 0, deleted: false };
  const query = (async (sql: string, v: unknown[]) => {
    state.asked++;
    if (state.down) throw new Error("down");
    if (sql.startsWith("insert")) {
      state.deleted = false;
      return [];
    }
    if (state.deleted) return [];
    if (sql.startsWith("select")) {
      const newer = row.format === v[0] && row.body && row.builtAt > (v[1] as Date).getTime();
      return newer ? [{ body: row.body }] : [];
    }
    if (sql.includes("returning")) {
      const old = row.format !== v[1] || row.builtAt < (v[2] as Date).getTime();
      if (row.claimedUntil > Date.now() || !old) return [];
      row.claimedUntil = Date.now() + (v[0] as number) * 1000;
      return [{ id: 1 }];
    }
    Object.assign(row, { format: v[0], builtAt: (v[1] as Date).getTime(), body: v[2], claimedUntil: 0 });
    return [];
  }) as Query;
  return { state, query };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T12:00:00Z") });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("stores a list that another instance then reads", async () => {
  const { query } = table();
  const one = createFileList(query, async (at) => empty(at));
  expect(await one.read()).toBeNull();
  await one.rebuild();
  const other = createFileList(query, async (at) => empty(at));
  const list = await other.read();
  expect(list).toEqual(empty(Date.now()));
  expect(other.isStale(list)).toBe(false);
  vi.advanceTimersByTime(HOUR + 1);
  expect(other.isStale(list)).toBe(true);
});

it("builds once when several instances ask, and not again while fresh", async () => {
  const { query } = table();
  const build = vi.fn(async (at: number) => empty(at));
  await Promise.all([createFileList(query, build).rebuild(), createFileList(query, build).rebuild()]);
  await createFileList(query, build).rebuild();
  expect(build).toHaveBeenCalledTimes(1);
});

it("waits before it tries again after a failed build", async () => {
  const { query } = table();
  const build = vi.fn(async (): Promise<Catalog> => Promise.reject(new Error("Drive")));
  const list = createFileList(query, build);
  await list.rebuild();
  await list.rebuild();
  expect(build).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(301_000);
  await list.rebuild();
  expect(build).toHaveBeenCalledTimes(2);
});

it("keeps showing its copy when the database is down, and asks once a minute", async () => {
  const { state, query } = table();
  const list = createFileList(query, async (at) => empty(at));
  await list.rebuild();
  state.down = true;
  state.asked = 0;
  expect(await list.read()).not.toBeNull();
  await list.read();
  expect(state.asked).toBe(1);
  expect(await createFileList(query, async (at) => empty(at)).read()).toBeNull();
});

it("skips a list of another shape and rebuilds it", async () => {
  const { state, query } = table();
  await createFileList(query, async (at) => empty(at)).rebuild();
  state.row.format = 99;
  const list = createFileList(query, async (at) => empty(at));
  expect(await list.read()).toBeNull();
  await list.rebuild();
  expect(state.row.format).toBe(1);
});

it("builds the list again after its row was deleted", async () => {
  const { state, query } = table();
  state.deleted = true;
  const list = createFileList(query, async (at) => empty(at));
  await list.rebuild();
  expect(await list.read()).not.toBeNull();
});

it("does not show a list that is days old", async () => {
  const { state, query } = table();
  const list = createFileList(query, async (at) => empty(at));
  await list.rebuild();
  state.down = true;
  vi.advanceTimersByTime(71 * HOUR);
  expect(await list.read()).not.toBeNull();
  vi.advanceTimersByTime(2 * HOUR);
  const old = await list.read();
  expect(old).toBeNull();
  expect(list.isStale(old)).toBe(true);
});
