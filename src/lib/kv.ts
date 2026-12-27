import { Redis } from "@upstash/redis";
import { env } from "./env";

const TIMEOUT_MS = 3_000;

export interface KV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
  delete(key: string): Promise<void>;
  getAndDelete(key: string): Promise<string | null>;
  /** The ttl starts with the first increment and is not extended by later ones. */
  increment(key: string, ttlSeconds: number): Promise<number>;
}

export function memoryKV(): KV {
  const store = new Map<string, { value: string; expiresAt: number }>();

  const read = (key: string) => {
    const entry = store.get(key);
    if (entry && entry.expiresAt <= Date.now()) {
      store.delete(key);
      return undefined;
    }
    return entry;
  };
  const expiry = (ttlSeconds?: number) =>
    ttlSeconds ? Date.now() + ttlSeconds * 1000 : Infinity;

  return {
    async get(key) {
      return read(key)?.value ?? null;
    },
    async set(key, value, ttlSeconds) {
      store.set(key, { value, expiresAt: expiry(ttlSeconds) });
    },
    async delete(key) {
      store.delete(key);
    },
    async getAndDelete(key) {
      const value = read(key)?.value ?? null;
      store.delete(key);
      return value;
    },
    async increment(key, ttlSeconds) {
      const entry = read(key);
      const count = Number(entry?.value ?? 0) + 1;
      store.set(key, {
        value: String(count),
        expiresAt: entry?.expiresAt ?? expiry(ttlSeconds),
      });
      return count;
    },
  };
}

export function upstashKV(): KV {
  const redis = new Redis({
    url: env("KV_REST_API_URL"),
    token: env("KV_REST_API_TOKEN"),
    // Values are strings; without this Upstash would parse stored JSON.
    automaticDeserialization: false,
    // A function gives each request its own deadline (retries included) and
    // makes the client throw; a plain signal would resolve as if it succeeded.
    signal: () => AbortSignal.timeout(TIMEOUT_MS),
  });

  return {
    async get(key) {
      return redis.get<string>(key);
    },
    async set(key, value, ttlSeconds) {
      await redis.set(key, value, ttlSeconds ? { ex: ttlSeconds } : undefined);
    },
    async delete(key) {
      await redis.del(key);
    },
    async getAndDelete(key) {
      return redis.getdel<string>(key);
    },
    async increment(key, ttlSeconds) {
      // One transaction, so a counter can never be left without a ttl.
      const [, count] = await redis
        .multi()
        .set(key, "0", { ex: ttlSeconds, nx: true })
        .incr(key)
        .exec<[unknown, number]>();
      return Number(count);
    },
  };
}
