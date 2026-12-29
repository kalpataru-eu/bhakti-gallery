-- Up Migration
-- What an admin changed in a main folder's picture (src/lib/folder-looks.ts).
create table folder_looks (
  folder   text primary key,
  color    text check (color ~ '^#[0-9a-f]{6}$'),
  -- A small square JPEG.
  photo    bytea check (length(photo) <= 300000),
  photo_at timestamptz,
  set_by   text not null,
  set_at   timestamptz not null default now(),
  check ((photo is null) = (photo_at is null))
);

-- Down Migration
drop table folder_looks;
