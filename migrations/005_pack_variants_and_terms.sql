alter table creators add column if not exists stage1_variant_id text;
alter table creators add column if not exists stage1_variant_title text;
alter table creators add column if not exists stage1_variant_options text;
alter table creators add column if not exists stage1_shopify_variant_id text;
alter table creators add column if not exists terms_accepted_at timestamptz;

alter table gift_orders add column if not exists variant_id text;
alter table gift_orders add column if not exists variant_title text;
alter table gift_orders add column if not exists variant_options text;
