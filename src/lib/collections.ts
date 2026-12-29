import type { Query } from "./db";
import type { Catalog, CatalogFile } from "./drive/catalog";

const TIMEOUT_MS = 8_000;
export const MAX_NAME = 100;
/** At most so many files are added at once. */
export const MAX_FILES = 1000;

export type CollectionKind = "album" | "playlist";
export type Collection = { id: string; kind: CollectionKind; name: string; files: string[]; favorite: boolean };

export const parseKind = (value: unknown): CollectionKind | undefined =>
  value === "album" || value === "playlist" ? value : undefined;

/** Where the member's own lists of a kind are. */
export const mineHref = (tab?: CollectionKind | "favorite") =>
  tab === "playlist" || tab === "favorite" ? `/mine?tab=${tab}` : "/mine";

const isId = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);

/** An album takes photos and videos, a playlist what our own player can play. */
export const fits = (kind: CollectionKind, file: CatalogFile) =>
  !file.openInDrive && (kind === "playlist") === (file.kind === "audio");

/** Those that are in the archive now, in the order given: whatever was taken out of it is not shown. */
export function present(kind: CollectionKind, ids: string[], catalog: Catalog): CatalogFile[] {
  const wanted = new Set(ids);
  const known = new Map(catalog.files.filter((file) => wanted.has(file.id)).map((file) => [file.id, file]));
  return [...wanted].flatMap((id) => {
    const file = known.get(id);
    return file && fits(kind, file) ? [file] : [];
  });
}

/** Whose they are: $1 is the address of who asks, and all addresses of a person share them. */
export const ownedBy = (table: string) => `${table}.owner in (
  select email from members where person = (select person from members where email = $1))`;
const MINE = ownedBy("collections");
const SELECT = `select id, kind, name, favorite_at is not null as favorite, array(
    select file from collection_items where collection = collections.id order by position) as files
  from collections where ${MINE}`;

/** A member's own albums and playlists. Every statement looks only at those of who asks. */
export function createCollections(query: Query) {
  const done = async (sql: string, values: unknown[]) => (await query(sql, values, TIMEOUT_MS)).length > 0;

  return {
    /** The favourite ones first, then the newest. */
    all: (by: string) =>
      query<Collection>(`${SELECT} order by favorite_at desc nulls last, created_at desc`, [by.toLowerCase()], TIMEOUT_MS),

    async find(by: string, id: string): Promise<Collection | null> {
      if (!isId(id)) return null;
      const [found] = await query<Collection>(`${SELECT} and id = $2`, [by.toLowerCase(), id], TIMEOUT_MS);
      return found ?? null;
    },

    async create(by: string, kind: CollectionKind, name: string): Promise<string> {
      const [row] = await query<{ id: string }>(
        "insert into collections (owner, kind, name) values ($1, $2, $3) returning id",
        [by.toLowerCase(), kind, name],
        TIMEOUT_MS,
      );
      return row.id;
    },

    /** How many were not in it yet; null if there is no such collection of theirs. */
    async add(by: string, id: string, kind: CollectionKind, files: string[]): Promise<number | null> {
      if (!isId(id)) return null;
      const [row] = await query<{ found: boolean; added: number }>(
        `with mine as (select id from collections where id = $2 and kind = $3 and ${MINE}),
              added as (
                insert into collection_items (collection, file)
                select mine.id, one.file from mine, unnest($4::text[]) with ordinality as one (file, place)
                order by one.place
                on conflict do nothing returning 1)
         select exists (select 1 from mine) as found, (select count(*) from added)::int as added`,
        [by.toLowerCase(), id, kind, files],
        TIMEOUT_MS,
      );
      return row.found ? row.added : null;
    },

    rename: async (by: string, id: string, name: string) =>
      isId(id) &&
      done(`update collections set name = $3 where id = $2 and ${MINE} returning 1`, [by.toLowerCase(), id, name]),

    favorite: async (by: string, id: string, on: boolean) =>
      isId(id) &&
      done(
        `update collections set favorite_at = case when $3 then now() end where id = $2 and ${MINE} returning 1`,
        [by.toLowerCase(), id, on],
      ),

    remove: async (by: string, id: string) =>
      isId(id) && done(`delete from collections where id = $2 and ${MINE} returning 1`, [by.toLowerCase(), id]),

    drop: async (by: string, id: string, file: string) =>
      isId(id) &&
      done(
        `delete from collection_items using collections
         where collection = collections.id and id = $2 and file = $3 and ${MINE} returning 1`,
        [by.toLowerCase(), id, file],
      ),

    /** The two change places. */
    swap: async (by: string, id: string, one: string, other: string) =>
      isId(id) &&
      done(
        `update collection_items item set position = beside.position
         from collection_items beside, collections
         where item.collection = collections.id and beside.collection = collections.id
           and collections.id = $2 and ${MINE}
           and ((item.file = $3 and beside.file = $4) or (item.file = $4 and beside.file = $3))
         returning 1`,
        [by.toLowerCase(), id, one, other],
      ),
  };
}
