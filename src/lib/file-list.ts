import { gunzipSync, gzipSync } from "node:zlib";
import type { Query } from "./db";
import type { Catalog } from "./drive/catalog";

/** Raise it when the shape of `Catalog` changes: an older list is then rebuilt. */
const FORMAT = 1;
const MAX_AGE_MS = 60 * 60 * 1000;
/** How long an instance shows its copy before it asks for a newer one. */
const RECHECK_MS = 60 * 1000;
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
      );
      if (row) held = JSON.parse(gunzipSync(row.body).toString("utf8")) as Catalog;
    } catch (error) {
      warn("read", error);
    }
    checkedAt = Date.now();
  }

  return {
    /** The newest list there is, however old; null if there is none. */
    async read(): Promise<Catalog | null> {
      if (Date.now() - checkedAt > RECHECK_MS) {
        checking ??= check().finally(() => (checking = undefined));
        await checking;
      }
      return held;
    },

    isStale: (list: Catalog | null) => !list || Date.now() - list.builtAt > MAX_AGE_MS,

    /** Builds and stores the list, unless it is fresh or being built elsewhere. */
    async rebuild(): Promise<void> {
      try {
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
