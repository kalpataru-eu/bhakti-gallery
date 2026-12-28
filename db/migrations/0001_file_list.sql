-- Up Migration
-- The list of every file name under the Public folder, as one gzipped JSON
-- (src/lib/file-list.ts). It is a copy of what Drive says and can be emptied at
-- any time: the site builds it again. One row, ever.
create table file_list (
  id            smallint primary key default 1 check (id = 1),
  -- The shape of the JSON; the code skips a list of another shape.
  format        integer not null default 0,
  built_at      timestamptz,
  body          bytea,
  -- Until then one instance is building it and the others leave it alone.
  claimed_until timestamptz
);
insert into file_list default values;

-- Down Migration
drop table file_list;
