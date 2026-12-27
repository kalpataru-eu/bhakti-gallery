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

## First steps (not built)
1. Design first: what people search and filter by, and who edits (a page on the site, or an import from a
   spreadsheet). Check ready-made catalogue tools before building.
2. Add a Postgres driver (read the current docs for Neon's serverless driver).
3. Schema changes as numbered SQL files in `db/migrations/`, applied by a small script that records what
   ran. Run it in the Vercel production build, so a merge updates production and you never need its URL.
4. The site must keep working when the database is empty or unreachable.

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
