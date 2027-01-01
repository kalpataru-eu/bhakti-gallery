import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAhead } from "@/lib/ahead";
import { audioUrl } from "@/lib/player";

const settle = () => vi.waitFor(() => {}).then(() => new Promise((done) => setTimeout(done, 5)));
const answer = (bytes: number) =>
  new Response(new Uint8Array(bytes), { headers: { "content-length": String(bytes) } });

let asked: string[];
beforeEach(() => {
  asked = [];
  let n = 0;
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:${++n}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});

describe("what is got ahead", () => {
  it("gets the next ones in order and gives the copy", async () => {
    const store = createAhead(async (url) => (asked.push(url), answer(10)), 100);
    expect(store.url("b")).toBe(audioUrl("b"));
    store.want("a", ["b", "c"]);
    await settle();
    expect(asked).toEqual([audioUrl("b"), audioUrl("c")]);
    expect(store.url("b")).toBe("blob:1");
    expect(store.has("a")).toBe(false);
  });

  it("keeps the one that is playing and lets go of the rest", async () => {
    const store = createAhead(async (url) => (asked.push(url), answer(10)), 100);
    store.want("a", ["b", "c"]);
    await settle();
    store.want("c", ["d"]);
    await settle();
    expect([store.has("b"), store.has("c"), store.has("d")]).toEqual([false, true, true]);
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:1");
    expect(asked).toHaveLength(3);
  });

  it("stops where the room ends", async () => {
    const store = createAhead(async (url) => (asked.push(url), answer(60)), 100);
    store.want("a", ["b", "c", "d"]);
    await settle();
    expect([store.has("b"), store.has("c")]).toEqual([true, false]);
    expect(asked).toHaveLength(2);
  });

  it("drops a download that is no longer wanted and starts the new one", async () => {
    let stopped = false;
    const store = createAhead((url, { signal }) => {
      asked.push(url);
      if (url !== audioUrl("b")) return Promise.resolve(answer(10));
      return new Promise((_, fail) => signal.addEventListener("abort", () => ((stopped = true), fail(new Error()))));
    }, 100);
    store.want("a", ["b", "c"]);
    store.want("x", ["y"]);
    await settle();
    expect(stopped).toBe(true);
    expect([store.has("b"), store.has("y")]).toEqual([false, true]);
  });

  it("tries again after a failure", async () => {
    vi.useFakeTimers();
    let n = 0;
    const store = createAhead(async () => (n++ ? answer(10) : new Response(null, { status: 502 })), 100);
    store.want("a", ["b"]);
    await vi.advanceTimersByTimeAsync(16_000);
    vi.useRealTimers();
    await settle();
    expect(store.has("b")).toBe(true);
  });
});
