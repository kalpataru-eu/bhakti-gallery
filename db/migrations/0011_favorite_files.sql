-- Up Migration
-- Single photos, videos and recordings with a heart, beside the folders (src/lib/favorites.ts).
create table favorite_files (
  owner      text not null references members (email) on delete cascade,
  file       text not null,
  created_at timestamptz not null default now(),
  primary key (owner, file)
);

-- Down Migration
drop table favorite_files;
