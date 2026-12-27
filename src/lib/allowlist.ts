import type { KV } from "./kv";

const STORE_KEY = "allowlist:v1";
const MAX_AGE_MS = 5 * 60 * 1000;

const normalize = (value: string) => value.trim().toLowerCase();

/** The list as it was read from the sheet at readAt. */
type Copy = { emails: Set<string>; readAt: number };

// Error messages can quote the data: Upstash appends the whole command, so a
// failed set would log every listed email. For store errors only the name is
// safe to log; a failed sheet read has no emails to quote.
const errorName = (error: unknown) =>
  error instanceof Error ? error.name : typeof error;

export function createAllowlist(o: {
  readRows: () => Promise<string[]>;
  kv: KV;
  now?: () => number;
}): { isAllowed(email: string): Promise<boolean> } {
  const now = o.now ?? Date.now;
  let cache: (Copy & { checkedAt: number }) | undefined;
  let pending: Promise<Set<string>> | undefined;

  function load(): Promise<Set<string>> {
    if (cache && now() - cache.checkedAt < MAX_AGE_MS) {
      return Promise.resolve(cache.emails);
    }
    // One read at a time, so a slow older one cannot overwrite a newer copy.
    pending ??= refresh().finally(() => {
      pending = undefined;
    });
    return pending;
  }

  async function refresh(): Promise<Set<string>> {
    const checkedAt = now();
    let copy: Copy;
    try {
      const rows = await o.readRows();
      const emails = rows.map(normalize).filter((row) => row.includes("@"));
      copy = { emails: new Set(emails), readAt: checkedAt };
      try {
        await o.kv.set(
          STORE_KEY,
          JSON.stringify({ readAt: checkedAt, emails }),
        );
      } catch (error) {
        console.error("allowlist: could not store the copy", errorName(error));
      }
    } catch (error) {
      console.error("allowlist: could not read the sheet", String(error));
      const stored = await storedCopy();
      const newest =
        stored && (!cache || stored.readAt > cache.readAt) ? stored : cache;
      // With no copy at all nothing is cached, so the next request retries.
      if (!newest) return new Set();
      copy = newest;
    }

    cache = { emails: copy.emails, readAt: copy.readAt, checkedAt };
    return copy.emails;
  }

  async function storedCopy(): Promise<Copy | undefined> {
    try {
      const json = await o.kv.get(STORE_KEY);
      if (json === null) return undefined;
      const { readAt, emails } = JSON.parse(json) as {
        readAt: number;
        emails: string[];
      };
      return { readAt, emails: new Set(emails) };
    } catch (error) {
      console.error(
        "allowlist: could not read the stored copy",
        errorName(error),
      );
      return undefined;
    }
  }

  return {
    async isAllowed(email) {
      return (await load()).has(normalize(email));
    },
  };
}
