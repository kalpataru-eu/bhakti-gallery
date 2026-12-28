-- Up Migration
-- Where the photos of a folder were taken, typed by an admin (src/lib/places.ts).
-- It holds for the folders inside it too, unless they have their own.
create table places (
  folder text primary key,
  place  text not null check (place = btrim(place) and place <> '' and length(place) <= 100),
  set_by text not null,
  set_at timestamptz not null default now()
);

-- Down Migration
drop table places;
