-- Up Migration
-- Who may enter the site, and who runs it (src/lib/members.ts). While it is
-- empty the site fills it once from the old Google sheet: the addresses are
-- personal data and cannot be written here, as the repo is public.
create table members (
  email    text primary key check (email = lower(btrim(email)) and email like '_%@_%'),
  role     text not null default 'user' check (role in ('admin', 'user')),
  -- The admin who added the address; null for those from the sheet.
  added_by text,
  added_at timestamptz not null default now()
);

-- Down Migration
drop table members;
