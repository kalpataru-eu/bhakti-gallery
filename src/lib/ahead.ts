import { audioUrl } from "./player";

/** About an hour of sound; a phone has to hold it all. */
export const ROOM_BYTES = 60 * 1024 * 1024;
const TRIES = 3;
const AGAIN_MS = 15_000;
/** As long as the server may take over one file; after it the connection is dead. */
const GIVE_UP_MS = 300_000;

/**
 * Recordings got whole before their turn. A locked phone may let nothing more
 * through, and then only what it already has can follow.
 */
export function createAhead(
  get: (url: string, init: { signal: AbortSignal }) => Promise<Response> = (url, init) => fetch(url, init),
  room = ROOM_BYTES,
) {
  const kept = new Map<string, { url: string; size: number }>();
  let wanted: string[] = [];
  let getting: { id: string; stop: AbortController } | undefined;

  const used = () => [...kept.values()].reduce((sum, { size }) => sum + size, 0);

  /** False when there is no more room. */
  async function fetchOne(id: string, signal: AbortSignal): Promise<boolean> {
    for (let tried = 1; ; tried++) {
      const one = new AbortController();
      const stop = () => one.abort();
      const timer = setTimeout(stop, GIVE_UP_MS);
      signal.addEventListener("abort", stop);
      try {
        const answer = await get(audioUrl(id), { signal: one.signal });
        if (!answer.ok) throw new Error(String(answer.status));
        const left = room - used();
        if (Number(answer.headers.get("content-length")) > left) {
          void answer.body?.cancel().catch(() => {});
          return false;
        }
        const blob = await answer.blob();
        if (signal.aborted || blob.size > left) return false;
        kept.set(id, { url: URL.createObjectURL(blob), size: blob.size });
        return true;
      } catch {
        if (signal.aborted || tried === TRIES) return false;
        await new Promise((done) => setTimeout(done, AGAIN_MS));
        if (signal.aborted) return false;
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
      }
    }
  }

  /** One at a time, in the order of playing. */
  async function work() {
    while (!getting) {
      const id = wanted.find((one) => !kept.has(one));
      if (!id) return;
      const mine = (getting = { id, stop: new AbortController() });
      const done = await fetchOne(id, mine.stop.signal);
      if (getting !== mine) return; // another has taken over
      getting = undefined;
      if (!done) return;
    }
  }

  return {
    /** `current` stays if it is here; `ids` are got, nearest first; the rest goes. */
    want(current: string | undefined, ids: string[]) {
      wanted = ids;
      for (const [id, { url }] of kept) {
        if (id === current || ids.includes(id)) continue;
        URL.revokeObjectURL(url);
        kept.delete(id);
      }
      if (getting && !ids.includes(getting.id)) {
        getting.stop.abort();
        getting = undefined;
      }
      void work();
    },
    has: (id: string) => kept.has(id),
    /** Its address here, or else on the site. */
    url: (id: string) => kept.get(id)?.url ?? audioUrl(id),
    count: () => kept.size,
  };
}

export const ahead = createAhead();
