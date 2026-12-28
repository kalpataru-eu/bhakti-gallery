import { Client } from "pg";

export type Query = <Row>(sql: string, values?: unknown[], timeoutMs?: number) => Promise<Row[]>;

/**
 * One question to the database over a connection of its own: they are minutes
 * apart, and a sleeping function would keep a pooled one open. `timeoutMs` is
 * for all of it, connecting and closing included.
 */
export const query: Query = async <Row>(sql: string, values: unknown[] = [], timeoutMs = 15_000) => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing");
  const client = new Client({
    // What pg does with "require" today; said outright, as pg 9 will check less.
    connectionString: url.replace("sslmode=require", "sslmode=verify-full"),
    connectionTimeoutMillis: timeoutMs,
    query_timeout: timeoutMs,
  });
  // A connection lost while idle is reported here, and must not end the process.
  client.on("error", () => {});
  const answer = (async () => {
    try {
      await client.connect();
      return (await client.query(sql, values)).rows as Row[];
    } finally {
      await client.end().catch(() => {});
    }
  })();
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The database did not answer in time")), timeoutMs);
  });
  try {
    return await Promise.race([answer, late]);
  } finally {
    clearTimeout(timer);
  }
};
