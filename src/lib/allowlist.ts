import type { KV } from "./kv";
import { normalize, type Member } from "./members";

const MAX_AGE_MS = 5 * 60 * 1000;

/** The members as they were in the database at readAt. */
type Copy = { members: Map<string, Member>; readAt: number };

// Error messages can quote the data: Upstash appends the whole command, so a
// failed set would log every listed email. For store errors only the name is
// safe to log; a failed database read has no emails to quote.
const errorName = (error: unknown) =>
  error instanceof Error ? error.name : typeof error;

const byEmail = (members: Member[]) => new Map(members.map((one) => [one.email, one]));

export function createAllowlist(o: {
  read: () => Promise<Member[]>;
  kv: KV;
  /** Of the copy that is used while the database is down. */
  storeKey: string;
  now?: () => number;
}) {
  const now = o.now ?? Date.now;
  let cache: (Copy & { checkedAt: number }) | undefined;
  let pending: Promise<Map<string, Member>> | undefined;

  function load(): Promise<Map<string, Member>> {
    if (cache && now() - cache.checkedAt < MAX_AGE_MS) {
      return Promise.resolve(cache.members);
    }
    // One read at a time, so a slow older one cannot overwrite a newer copy.
    pending ??= refresh().finally(() => {
      pending = undefined;
    });
    return pending;
  }

  async function refresh(): Promise<Map<string, Member>> {
    const checkedAt = now();
    let copy: Copy;
    try {
      const members = await o.read();
      copy = { members: byEmail(members), readAt: checkedAt };
      try {
        await o.kv.set(
          o.storeKey,
          JSON.stringify({ readAt: checkedAt, members }),
        );
      } catch (error) {
        console.error("allowlist: could not store the copy", errorName(error));
      }
    } catch (error) {
      console.error("allowlist: could not read the database", String(error));
      const stored = await storedCopy();
      const newest =
        stored && (!cache || stored.readAt > cache.readAt) ? stored : cache;
      // With no copy at all nothing is cached, so the next request retries.
      if (!newest) return new Map();
      copy = newest;
    }

    cache = { ...copy, checkedAt };
    return copy.members;
  }

  async function storedCopy(): Promise<Copy | undefined> {
    try {
      const json = await o.kv.get(o.storeKey);
      if (json === null) return undefined;
      const { readAt, members } = JSON.parse(json) as {
        readAt: number;
        members: Member[];
      };
      return { readAt, members: byEmail(members) };
    } catch (error) {
      console.error(
        "allowlist: could not read the stored copy",
        errorName(error),
      );
      return undefined;
    }
  }

  return {
    async isAllowed(email: string): Promise<boolean> {
      return (await load()).has(normalize(email));
    },
    async isAdmin(email: string): Promise<boolean> {
      return (await load()).get(normalize(email))?.admin === true;
    },
    /** After a change here; other instances see it within MAX_AGE_MS. */
    forget(): void {
      if (cache) cache.checkedAt = -Infinity;
    },
  };
}
