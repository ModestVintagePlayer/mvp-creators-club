alter table creators add column if not exists collabs_invited_at timestamptz;
alter table creators add column if not exists collabs_code text;
