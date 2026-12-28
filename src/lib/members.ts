import type { Query } from "./db";

export type Member = { email: string; admin: boolean };
export type Change = "done" | "same" | "refused";

const TIMEOUT_MS = 8_000;

export const normalize = (value: string) => value.trim().toLowerCase();

/**
 * The members table. Every change checks in the same statement that whoever
 * asks is an admin at that moment. Nobody can change themselves, and the admins
 * are locked meanwhile, so at least one always remains.
 */
export function createMembers(query: Query, readSheet: () => Promise<string[][]>) {
  const select = () =>
    query<Member>("select email, role = 'admin' as admin from members order by email", [], TIMEOUT_MS);

  /** The first time only: the people from the sheet that was used before. */
  async function fill(): Promise<void> {
    const people = new Map<string, string>();
    for (const [email = "", role = ""] of await readSheet()) {
      if (/.@./.test(normalize(email))) people.set(normalize(email), normalize(role) === "admin" ? "admin" : "user");
    }
    const roles = [...people.values()];
    // Without an admin nobody could ever change the list again.
    if (!roles.includes("admin")) throw new Error("The old sheet names no admin");
    await query(
      `insert into members (email, role) select * from unnest($1::text[], $2::text[])
       on conflict do nothing`,
      [[...people.keys()], roles],
      TIMEOUT_MS,
    );
  }

  async function change(statement: string, values: string[]): Promise<Change> {
    const [row] = await query<{ allowed: boolean | null; done: boolean }>(
      `with admins as (select email from members where role = 'admin' order by email for update),
            asked as (select coalesce(bool_or(email = $1), false) as allowed from admins),
            changed as (${statement} returning 1)
       select asked.allowed, exists (select 1 from changed) as done from asked`,
      values.map(normalize),
      TIMEOUT_MS,
    );
    if (!row.allowed) return "refused";
    return row.done ? "done" : "same";
  }

  return {
    async read(): Promise<Member[]> {
      const members = await select();
      if (members.length) return members;
      await fill();
      return select();
    },
    add: (by: string, email: string) =>
      change(
        `insert into members (email, added_by) select $2, $1 from asked where allowed
         on conflict do nothing`,
        [by, email],
      ),
    remove: (by: string, email: string) =>
      change("delete from members where email = $2 and email <> $1 and (select allowed from asked)", [by, email]),
    setRole: (by: string, email: string, role: "admin" | "user") =>
      change(
        `update members set role = $3
         where email = $2 and email <> $1 and role <> $3 and (select allowed from asked)`,
        [by, email, role],
      ),
  };
}
