-- Up Migration
-- When members came and for how long (src/lib/statistics.ts), for admins. A pause of half
-- an hour ends a visit. Nothing here says what somebody looked at.
create table visits (
  id         bigint generated always as identity primary key,
  owner      text not null references members (email) on delete cascade,
  started_at timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  seconds    integer not null default 0
);
create index visits_owner on visits (owner, last_at);

-- How many times each file was opened on a day, whoever by: not noted on purpose.
create table views (
  file  text not null,
  day   date not null default current_date,
  times integer not null default 0,
  primary key (file, day)
);

-- Down Migration
drop table views;
drop table visits;
