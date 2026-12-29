import type { Query } from "./db";
import { DETAILS, type Detail, type Student } from "./students";

export type Member = { email: string; admin: boolean };
type Details = Record<Detail, string | null>;
export type Person = { id: string; emails: string[]; admin: boolean; active: boolean; photo: boolean } & Details;
export type Change = "done" | "same" | "refused";

const TIMEOUT_MS = 8_000;
const collator = new Intl.Collator("bg", { sensitivity: "base", numeric: true });

export const normalize = (value: string) => value.trim().toLowerCase();

type Row = Member & { person: string; active: boolean; photo: boolean } & Details;

const COLUMNS = [...DETAILS, "photo"];
/** What is known stays; only the gaps are filled. */
const FILL_GAPS = COLUMNS.map((column) => `${column} = coalesce(people.${column}, excluded.${column})`).join(", ");

/** One entry a person; admins first, then by the alphabet: by name, or by address where there is none. */
export function byPerson(rows: Row[]): Person[] {
  const people = new Map<string, Person>();
  for (const { person, email, ...rest } of rows.toSorted((a, b) => collator.compare(a.email, b.email))) {
    const known = people.get(person);
    if (known) known.emails.push(email);
    else people.set(person, { id: person, emails: [email], ...rest });
  }
  const label = ({ name, emails }: Person) => name ?? emails[0];
  return [...people.values()].sort(
    (a, b) => Number(b.admin) - Number(a.admin) || collator.compare(label(a), label(b)),
  );
}

/**
 * The members table. Every change checks in the same statement that whoever
 * asks is an admin at that moment. Nobody can change themselves, and the admins
 * are locked meanwhile, so at least one always remains. A role, a stop
 * and a removal go for all the addresses of a person.
 */
export function createMembers(query: Query, readSheet: () => Promise<string[][]>) {
  /** Those who may enter; whoever is stopped is as good as not there. */
  const select = () =>
    query<Member>("select email, role = 'admin' as admin from members where active order by email", [], TIMEOUT_MS);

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

  /**
   * $1 is who asks, $2 the address it is about, `target` its row. `then` holds
   * further steps, each to look at `changed` before it acts.
   */
  async function change(statement: string, values: [string, string, ...unknown[]], then = ""): Promise<Change> {
    const [by, email, ...rest] = values;
    const [row] = await query<{ allowed: boolean | null; done: boolean }>(
      `with admins as (select email, person from members where role = 'admin' and active order by email for update),
            asked as (select coalesce(bool_or(email = $1), false) as allowed from admins),
            mine as (select person from admins where email = $1),
            target as (select person, role, active from members where email = $2),
            changed as (${statement} returning 1)${then}
       select asked.allowed, exists (select 1 from changed) as done from asked`,
      [normalize(by), normalize(email), ...rest],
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
    /** With the names, for admins. They are left out of `read`, whose answer is copied to the store. */
    people: async () =>
      byPerson(
        await query<Row>(
          `select email, role = 'admin' as admin, active, person, ${DETAILS.join(", ")}, photo is not null as photo
           from members left join people using (person)`,
          [],
          TIMEOUT_MS,
        ),
      ),
    /** An empty name removes it. */
    rename: (by: string, email: string, name: string) =>
      change(
        `insert into people (person, name) select person, nullif($3, '') from target
         where (select allowed from asked)
         on conflict (person) do update set name = excluded.name`,
        [by, email, name],
      ),
    setPhoto: (by: string, email: string, photo: Buffer) =>
      change(
        `insert into people (person, photo) select person, $3::bytea from target
         where (select allowed from asked)
         on conflict (person) do update set photo = excluded.photo`,
        [by, email, photo],
      ),
    /** Of who has this address. */
    async photoOf(email: string): Promise<Buffer | null> {
      const [row] = await query<{ photo: Buffer | null }>(
        "select photo from members join people using (person) where email = lower($1)",
        [email],
        TIMEOUT_MS,
      );
      return row?.photo ?? null;
    },
    async photo(person: string): Promise<Buffer | null> {
      const [row] = await query<{ photo: Buffer | null }>(
        "select photo from people where person = $1",
        [person],
        TIMEOUT_MS,
      );
      return row?.photo ?? null;
    },
    /**
     * Notes what the students' sheet says about those who are members already;
     * nobody is added. Addresses in one cell are one person. Returns how many
     * people were found.
     */
    async fillFrom(by: string, students: Student[]): Promise<number> {
      for (const { emails } of students) {
        for (const other of emails.slice(1)) await this.join(by, emails[0], other);
      }
      const rows = students.flatMap(({ emails, ...known }) => emails.map((email) => ({ email, known })));
      const types = COLUMNS.map((column, i) => `$${i + 3}::${column === "photo" ? "bytea" : "text"}[]`);
      const found = await query(
        `insert into people (person, ${COLUMNS.join(", ")})
         select distinct on (person) person, ${COLUMNS.map((column) => `sheet.${column}`).join(", ")}
         from unnest($2::text[], ${types.join(", ")})
              with ordinality as sheet (email, ${COLUMNS.join(", ")}, place)
         join members using (email)
         where exists (select 1 from members where email = $1 and role = 'admin' and active)
         order by person, place
         on conflict (person) do update set ${FILL_GAPS}
         returning person`,
        [
          normalize(by),
          rows.map(({ email }) => email),
          ...DETAILS.map((field) => rows.map(({ known }) => known[field] ?? null)),
          rows.map(({ known }) => known.photo ?? null),
        ],
        30_000,
      );
      return found.length;
    },
    /**
     * The addresses of `other` go to the person with `email`. Not when the roles
     * differ or one is stopped: joining must not give rights to anyone or take
     * them away.
     */
    join: (by: string, email: string, other: string) =>
      change(
        `update members set person = (select person from target)
         where person = (select person from members where email = $3)
           and person <> (select person from target)
           and role = (select role from target)
           and active = (select active from target)
           and (select allowed from asked)`,
        [by, email, normalize(other)],
        `, kept as (
             insert into people (person, ${COLUMNS.join(", ")})
             select target.person, ${COLUMNS.map((column) => `people.${column}`).join(", ")} from target, people
             where people.person = (select person from members where email = $3)
               and exists (select 1 from changed)
             on conflict (person) do update set ${FILL_GAPS}),
           gone as (
             delete from people where person = (select person from members where email = $3)
               and exists (select 1 from changed))`,
      ),
    /** The address becomes a person of its own, without a name. */
    split: (by: string, email: string) =>
      change(
        `update members set person = gen_random_uuid()
         where email = $2 and (select allowed from asked)
           and exists (select 1 from members other where other.email <> $2 and other.person = members.person)`,
        [by, email],
      ),
    add: (by: string, email: string) =>
      change(
        `insert into members (email, added_by) select $2, $1 from asked where allowed
         on conflict do nothing`,
        [by, email],
      ),
    remove: (by: string, email: string) =>
      change(
        `delete from members where person = (select person from target)
           and person <> (select person from mine) and (select allowed from asked)`,
        [by, email],
        `, gone as (
             delete from people where person = (select person from target)
               and exists (select 1 from changed))`,
      ),
    setActive: (by: string, email: string, active: boolean) =>
      change(
        `update members set active = $3::boolean where person = (select person from target)
           and person <> (select person from mine) and active <> $3::boolean and (select allowed from asked)`,
        [by, email, active],
      ),
    setRole: (by: string, email: string, role: "admin" | "user") =>
      change(
        `update members set role = $3 where person = (select person from target)
           and person <> (select person from mine) and role <> $3 and (select allowed from asked)`,
        [by, email, role],
      ),
  };
}
