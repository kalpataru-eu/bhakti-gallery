-- Up Migration
-- Videos and recordings a member began and did not finish (src/lib/progress.ts). Personal, as
-- the albums are. What is finished or let go is deleted: this is no history.
create table progress (
  owner      text not null references members (email) on delete cascade,
  file       text not null,
  seconds    integer not null check (seconds > 0),
  length     integer check (length > 0),
  updated_at timestamptz not null default now(),
  primary key (owner, file)
);

-- Down Migration
drop table progress;
