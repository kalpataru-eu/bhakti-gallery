-- Up Migration
-- An admin can stop someone's access and give it back without losing what is noted about them.
alter table members add column active boolean not null default true;

-- Down Migration
alter table members drop column active;
