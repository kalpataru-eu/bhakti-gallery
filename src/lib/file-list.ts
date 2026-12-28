import { gunzipSync, gzipSync } from "node:zlib";
import type { Query } from "./db";
import type { Catalog } from "./drive/catalog";

/** Raise it when the shape of `Catalog` changes: an older list is then rebuilt. */
const FORMAT = 1;
const MAX_AGE_MS = 60 * 60 * 1000;
/** An older one is not shown: it may name files long taken out of the folder. */
const MAX_SHOWN_MS = 3 * 24 * 60 * 60 * 1000;
/** How long an instance shows its copy before it asks for a newer one. */
const RECHECK_MS = 60 * 1000;
/** The same while it has none to show. */
const RETRY_MS = 5 * 1000;
/** A page waits for this, so a database that hangs must not hold it long. */
const READ_TIMEOUT_MS = 2_000;
// As long as a build may run (the pages' maxDuration).
const CLAIM_SECONDS = 300;

/**
 * The list of names, kept in the database and in memory. Nothing here throws:
 * without a database the pages show what they can without the list.
 */
export function createFileList(query: Query, build: (builtAt: number) => Promise<Catalog>) {
  let held: Catalog | null = null;
  let checkedAt = -Infinity;
  let checking: Promise<void> | undefined;
  const warn = (what: string, error: unknown) =>
    console.error(`File list ${what} failed`, (error as { code?: string }).code ?? (error as Error).name);

  async function check() {
    try {
      const [row] = await query<{ body: Buffer }>(
        "select body from file_list where format = $1 and body is not null and built_at > $2",
        [FORMAT, new Date(held?.builtAt ?? 0)],
        READ_TIMEOUT_MS,
      );
      if (row) held = JSON.parse(gunzipSync(row.body).toString("utf8")) as Catalog;
    } catch (error) {
      warn("read", error);
    }
    checkedAt = Date.now();
  }

  return {
    /** The newest list there is; null if there is none, or only a very old one. */
    async read(): Promise<Catalog | null> {
      if (Date.now() - checkedAt > (held ? RECHECK_MS : RETRY_MS)) {
        checking ??= check().finally(() => (checking = undefined));
        await checking;
      }
      return held && Date.now() - held.builtAt < MAX_SHOWN_MS ? held : null;
    },

    isStale: (list: Catalog | null) => !list || Date.now() - list.builtAt > MAX_AGE_MS,

    /** Builds and stores the list, unless it is fresh or being built elsewhere. */
    async rebuild(): Promise<void> {
      try {
        // The row may have been deleted; without it nothing could be claimed.
        await query("insert into file_list default values on conflict do nothing");
        const claimed = await query(
          `update file_list set claimed_until = now() + make_interval(secs => $1)
           where (claimed_until is null or claimed_until < now())
             and (format <> $2 or built_at is null or built_at < $3)
           returning id`,
          [CLAIM_SECONDS, FORMAT, new Date(Date.now() - MAX_AGE_MS)],
        );
        if (!claimed.length) return;
        // Dated from the start of the scan: that is how old its data is.
        const list = await build(Date.now());
        // After a failure the claim stays, so that retries are spaced out.
        await query(
          "update file_list set format = $1, built_at = $2, body = $3, claimed_until = null",
          [FORMAT, new Date(list.builtAt), gzipSync(JSON.stringify(list))],
        );
        held = list;
      } catch (error) {
        warn("build", error);
      }
    },
  };
}
