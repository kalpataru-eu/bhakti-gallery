import { ownedBy } from "./collections";
import type { Query } from "./db";
import type { MediaKind } from "./drive/types";

// Pages wait for it.
const TIMEOUT_MS = 3_000;
const KEPT = 200;
/** Songs and short clips are begun anew, not continued. */
const LEAST_S = { video: 120, audio: 600 };

/** `length` is null while it is not known. */
export type Progress = { file: string; seconds: number; length: number | null };

export const isLong = (kind: MediaKind, length: number | null) =>
  kind !== "photo" && (length === null || length >= LEAST_S[kind]);

/** Closing words and applause are not waited for. */
export const isDone = (seconds: number, length: number | null) => length !== null && seconds >= length * 0.95;

/** "остават 12 мин"; without a length, how far it got. */
export function leftText({ seconds, length }: Progress): string {
  const minutes = Math.max(1, Math.round((length === null ? seconds : length - seconds) / 60));
  const hours = Math.floor(minutes / 60);
  const text = [hours && `${hours} ч`, minutes % 60 && `${minutes % 60} мин`].filter(Boolean).join(" ");
  return length === null ? `гледано ${text}` : `остават ${text}`;
}

/** Every statement looks only at what belongs to who asks. */
export function createProgress(query: Query) {
  const MINE = ownedBy("progress");
  return {
    /** The latest first; of a person with several addresses, the last place of each file. */
    all: (by: string) =>
      query<Progress>(
        `select file, seconds, length from (
           select distinct on (file) file, seconds, length, updated_at from progress
           where ${MINE} order by file, updated_at desc) one
         order by updated_at desc limit ${KEPT}`,
        [by.toLowerCase()],
        TIMEOUT_MS,
      ),

    async save(by: string, { file, seconds, length }: Progress): Promise<void> {
      await query(
        `insert into progress (owner, file, seconds, length) values ($1, $2, $3, $4)
         on conflict (owner, file) do update
         set seconds = excluded.seconds, length = coalesce(excluded.length, progress.length), updated_at = now()`,
        [by.toLowerCase(), file, seconds, length],
        TIMEOUT_MS,
      );
    },

    async forget(by: string, file: string): Promise<void> {
      await query(`delete from progress where ${MINE} and file = $2`, [by.toLowerCase(), file], TIMEOUT_MS);
    },
  };
}

/** For pages that must be shown even when the database does not answer. */
export async function begun(query: Query, by: string): Promise<Progress[]> {
  try {
    return await createProgress(query).all(by);
  } catch (error) {
    console.error("progress: could not read", (error as Error).name);
    return [];
  }
}

/** Where each of these was left, for the player. */
export const placesOf = (all: Progress[], ids: string[]): Record<string, number> => {
  const wanted = new Set(ids);
  return Object.fromEntries(all.filter(({ file }) => wanted.has(file)).map(({ file, seconds }) => [file, seconds]));
};

/**
 * Tells the server how far it got; 0 lets go of it. Runs in the browser, and
 * as the page is closed too, so nobody waits for the answer.
 */
export function sendProgress(file: string, seconds: number, length?: number) {
  const body = JSON.stringify({ file, seconds: Math.floor(seconds), length: length ? Math.floor(length) : undefined });
  return fetch("/api/progress", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).then(
    (response) => response.ok,
    () => false,
  );
}
