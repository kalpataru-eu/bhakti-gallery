import type { KV } from "./kv";

const STORE_KEY = "allowlist:v1";
const MAX_AGE_MS = 5 * 60 * 1000;

const normalize = (value: string) => value.trim().toLowerCase();

export function createAllowlist(o: {
  readRows: () => Promise<string[]>;
  kv: KV;
  now?: () => number;
}): { isAllowed(email: string): Promise<boolean> } {
  const now = o.now ?? Date.now;
  let cache: { emails: Set<string>; readAt: number } | undefined;

  async function load(): Promise<Set<string>> {
    const readAt = now();
    if (cache && readAt - cache.readAt < MAX_AGE_MS) return cache.emails;

    let emails: Set<string>;
    try {
      const rows = await o.readRows();
      emails = new Set(rows.map(normalize).filter((row) => row.includes("@")));
      try {
        await o.kv.set(STORE_KEY, JSON.stringify([...emails]));
      } catch (error) {
        console.error("allowlist: could not store the copy", error);
      }
    } catch (error) {
      console.error("allowlist: could not read the sheet", error);
      const stored = await storedCopy();
      // With no copy at all nothing is cached, so the next request retries.
      if (!stored) return new Set();
      emails = stored;
    }

    cache = { emails, readAt };
    return emails;
  }

  async function storedCopy(): Promise<Set<string> | undefined> {
    try {
      const json = await o.kv.get(STORE_KEY);
      if (json !== null) return new Set(JSON.parse(json) as string[]);
    } catch (error) {
      console.error("allowlist: could not read the stored copy", error);
    }
    return cache?.emails;
  }

  return {
    async isAllowed(email) {
      return (await load()).has(normalize(email));
    },
  };
}
