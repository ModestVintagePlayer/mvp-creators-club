alter table content_uploads add column if not exists scaled_paid_ad boolean not null default false;
alter table content_uploads add column if not exists bonus_earned_at timestamptz;
