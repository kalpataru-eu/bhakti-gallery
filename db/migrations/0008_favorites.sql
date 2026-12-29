-- Up Migration
-- What a member keeps at the top of the start page (src/lib/favorites.ts): folders of the
-- archive, by Drive id, and their own albums and playlists. Seen by every address of the person.
create table favorite_folders (
  owner      text not null references members (email) on delete cascade,
  folder     text not null,
  created_at timestamptz not null default now(),
  primary key (owner, folder)
);
alter table collections add column favorite_at timestamptz;

-- Down Migration
alter table collections drop column favorite_at;
drop table favorite_folders;
