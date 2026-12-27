# Metadata and the database

Set up 2026-12-27. **No code uses the database yet.**

## Where things are stored
| What | Where |
|---|---|
| Media files | the shared drive (never copied) |
| Metadata (title, speaker, date, place, event, topic, language) | Postgres (Neon), keyed by Drive file or folder ID |
| Thumbnails of photos and videos | Drive makes them; store nothing |
| Album covers and icons | image files in the drive's Admin folder; store their IDs in the database |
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
2. Add a query driver for the app (read the current docs for Neon's serverless driver; `pg` is installed).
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

Edit pages need their own permission check: being on the permission sheet allows viewing only.
