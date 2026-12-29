# Metadata and the database

Set up 2026-12-27. The site keeps its file list there; the only metadata yet is the places.

## All tables
| Table | Holds | Migration |
|---|---|---|
| `file_list` | the names of everything under Public, one row | 0001 |
| `members`, `people` | who may enter and in what role; what an admin notes about a person | 0002, 0004, 0005, 0006 |
| `places` | where the photos of a folder were taken | 0003 |
| `collections`, `collection_items` | a member's own albums and playlists | 0007 |
| `favorite_folders`, `favorite_files` | hearts | 0008, 0011 |
| `progress` | where a video or a recording was left | 0009 |
| `visits`, `views` | statistics | 0010 |
| `folder_looks` | colour and photo of the main folders | 0012 |

## Where things are stored
| What | Where |
|---|---|
| Media files | the shared drive (never copied) |
| Metadata (title, speaker, date, place, event, topic, language) | Postgres (Neon), keyed by Drive file or folder ID |
| Thumbnails of photos and videos | Drive makes them; store nothing |
| Book covers | image files in the drive's `Admin/Covers`, found by name (`src/lib/drive/covers.ts`) |
| Other covers and icons | image files in the drive's Admin folder; store their IDs in the database |
| Sessions, sign-in links, caches | Upstash Redis (not for metadata) |

Never put metadata exports or personal data in git: the repo is public.

The Drive file ID survives renaming and moving, so it is the only key. Never key on names or paths.

## Two databases, one Neon instance (`bhakti-gallery-db`, Frankfurt, free plan)
- **Development** (`bhakti_dev`): yours. Its user can create and drop anything there and cannot
  connect to production. Put `DATABASE_URL` and `DATABASE_URL_UNPOOLED` in `.env.local`
  (Victor shares them privately).
- **Production**: the same two variable names, set on Vercel by the Neon integration. Do not add them
  to `.env.op`: `scripts/vercel-env-sync.sh` would overwrite them.

Use `DATABASE_URL` (pooled) in the app and `DATABASE_URL_UNPOOLED` for schema changes.

## The file list (built)
`file_list` has one row: the names of everything under the Public folder, as gzipped JSON
(`src/lib/file-list.ts`). It is a copy of Drive and safe to empty. A page opened when it is over an hour
old rebuilds it after answering; one instance at a time, and after a failure it waits five minutes.
A list over three days old is not shown. Raise `FORMAT` there when the shape of `Catalog` changes. Without a database (preview builds) or with one
that is down, the home page and folders still work.

## Members (built)
`members` says who may enter and who is an admin (`src/lib/members.ts`). Changes go through `/members` only.
An empty table is filled once from the old Google sheet (`ALLOWLIST_SHEET_ID`: address in column A, "admin" in B).
Each change checks in its own statement that the sender is an admin now; nobody can change themselves, so an
admin always remains. The site rereads the table every 5 minutes and keeps a copy in Redis for when the
database is down. Development has its own table and its own copy: adding someone there gives no live access.

Someone with `active` false stays in the table but may not enter (an instance notices within 5 minutes).
Addresses of one person carry the same `person`; a role and a removal go for all of them. `people` holds what an
admin notes about a person: name, photo and what the students' sheet says of them, phone and birthday
included (`src/lib/students.ts`). A button on `/members` fills the gaps from the sheet and adds nobody. Admins
alone see it, and it is not copied to Redis.

## Places (built)
`places` says where the photos of a folder were taken (`src/lib/places.ts`): an admin types it on the folder's
page, and it holds for the folders inside too, unless they have their own. The rest of what the "i" on a photo
shows (`/api/photo/[id]`) is read from Drive, or from the photo itself, when it is pressed; nothing is stored.

## A member's own albums and playlists (built)
`collections` and `collection_items` (`src/lib/collections.ts`, page `/mine`). An album takes photos and videos, a
playlist audio. Only Drive ids are kept: names, and whether a file is still in the archive, come from `file_list`,
so what leaves Public is no longer shown. They belong to an address and are seen by all addresses of that person,
and by nobody else, admins included. Removing the member removes them.

## Favourites (built)
A heart keeps a folder (`favorite_folders`), a single photo, video or recording (`favorite_files`) or an own album or playlist (`collections.favorite_at`) on
the start page and on the third tab of `/mine` (`src/lib/favorites.ts`). Personal, like the albums. Without the
database there are no hearts and the pages work as before.

## Begun and not finished (built)
`progress` says where a member left a video or a recording (`src/lib/progress.ts`, `/api/progress`): the strip
"Продължи" on the start page. Audio is exact. Drive's player tells nothing, so for a video the time its page was in
sight is counted; Drive gives the length and starts from `&t=`. From 95% on, or by the ✕, the row is deleted.
Videos under 2 minutes and audio under 10 are left out.

## Statistics (built)
`visits` (who came, when, for how long) and `views` (how many times a file was opened on a day), both filled by
`/api/pulse` and shown to admins on `/statistics` (`src/lib/statistics.ts`). A view does not say whose it was, and
must not: members are told so on `/privacy`. "Most popular" for everyone can be read from `views`.

## Looks of the main folders (built)
`folder_looks` holds only what an admin changed on `/pictures`: the colour behind a main folder's picture and, for a
folder named after a person, a photo (a square JPEG up to 300 KB). What is not changed comes from `LOOKS` in
`src/lib/folder-looks.ts`, by Drive folder id. The photos go to members only (`/api/folder-photo/[id]`) and never into
git. Development has its own table: a colour tried there does not reach the live site.

## Days of photos, videos and recordings (nothing stored)
The day of a photo is the camera's, kept in `file_list`; of a video or a recording it is read from the file name
(`src/lib/drive/label.ts`, `months.ts`). Without one it stands in the month or year of its folder, else last.

## Changing tables (built)
1. Add a file `db/migrations/0001_short_name.sql` (then `0002_…`), starting with the line `-- Up Migration`.
2. `npm run db:migrate` applies it to your development database (`.env.local`). Check it.
3. Commit and merge. The production build runs the same file against production before building the site.

- A file that has run is never edited or renamed: add a new one.
- All new files run in one transaction; if one fails, nothing changes and the deploy stops.
- Preview builds never touch a database.
- The migration runs before the new code is live, so keep it compatible with the running site
  (add columns first; drop or rename only in a later merge).
- Data does not move from development to production. Load real data by a migration or an import on the site.

## Next (not built)
1. Design first: what people search and filter by, and who edits (a page on the site, or an import from a
   spreadsheet). Check ready-made catalogue tools before building.
2. Queries go through `src/lib/db.ts`, which opens a connection for each: fine for the file list, too slow
   for many small ones.
3. The site must keep working when the database is empty or unreachable.

A starting point, to be revised by the design:

```sql
create table items (
  drive_id    text primary key,
  title       text,
  speaker     text,
  recorded_on date,
  place       text,
  event       text,
  topic       text,
  language    text,
  updated_at  timestamptz not null default now()
);
```

Edit pages need their own permission check (`requireAdmin`): being a member allows viewing only.
