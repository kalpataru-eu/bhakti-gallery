-- Up Migration
-- As they are written in the students' sheet; seen by admins only, like the rest of the table.
alter table people add column phone text, add column birthday text;

-- Down Migration
alter table people drop column phone, drop column birthday;
