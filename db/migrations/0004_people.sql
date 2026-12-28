-- Up Migration
-- One person may enter with several addresses: they carry the same `person`.
alter table members add column person uuid not null default gen_random_uuid();
create index members_person on members (person);

-- What an admin notes about a person, seen by admins only.
create table people (
  person            uuid primary key,
  name              text check (name = btrim(name) and name <> ''),
  civil_name        text,
  home              text,
  initiated         text,
  second_initiation text,
  shiksha           text,
  service           text,
  work              text,
  -- A small JPEG or PNG.
  photo             bytea check (length(photo) <= 1000000)
);

-- Down Migration
drop table people;
alter table members drop column person;
