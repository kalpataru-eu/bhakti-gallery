import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryKV } from "@/lib/kv";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("memoryKV", () => {
  it("stores, reads and deletes", async () => {
    const kv = memoryKV();
    expect(await kv.get("k")).toBeNull();
    await kv.set("k", "v");
    expect(await kv.get("k")).toBe("v");
    await kv.delete("k");
    expect(await kv.get("k")).toBeNull();
  });

  it("expires after the ttl", async () => {
    const kv = memoryKV();
    await kv.set("k", "v", 10);
    vi.advanceTimersByTime(9_999);
    expect(await kv.get("k")).toBe("v");
    vi.advanceTimersByTime(1);
    expect(await kv.get("k")).toBeNull();
  });

  it("getAndDelete returns a value once", async () => {
    const kv = memoryKV();
    await kv.set("k", "v");
    const both = await Promise.all([kv.getAndDelete("k"), kv.getAndDelete("k")]);
    expect(both).toEqual(["v", null]);
  });

  it("increment counts within a window that does not slide", async () => {
    const kv = memoryKV();
    expect(await kv.increment("n", 10)).toBe(1);
    vi.advanceTimersByTime(9_000);
    expect(await kv.increment("n", 10)).toBe(2);
    vi.advanceTimersByTime(1_000);
    expect(await kv.increment("n", 10)).toBe(1);
  });
});
