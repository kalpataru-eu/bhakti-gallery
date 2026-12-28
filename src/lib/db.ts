import { Client } from "pg";

export type Query = <Row>(sql: string, values?: unknown[]) => Promise<Row[]>;

/**
 * One question to the database over a connection of its own: they are minutes
 * apart, and a sleeping function would keep a pooled one open.
 */
export const query: Query = async <Row>(sql: string, values: unknown[] = []) => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is missing");
  const client = new Client({
    // What pg does with "require" today; said outright, as pg 9 will check less.
    connectionString: url.replace("sslmode=require", "sslmode=verify-full"),
    connectionTimeoutMillis: 5_000,
    query_timeout: 15_000,
  });
  // A connection lost while idle is reported here, and must not end the process.
  client.on("error", () => {});
  try {
    await client.connect();
    return (await client.query(sql, values)).rows as Row[];
  } finally {
    await client.end().catch(() => {});
  }
};
