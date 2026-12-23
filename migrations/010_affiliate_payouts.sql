alter table creators add column if not exists discount_code text;
alter table creators add column if not exists discount_status text;
alter table creators add column if not exists shopify_discount_id text;
alter table creators add column if not exists payout_method text;
alter table creators add column if not exists payout_email text;

create unique index if not exists creators_discount_code_uidx
  on creators (discount_code)
  where discount_code is not null;

create table if not exists affiliate_orders (
  id text primary key,
  creator_id text not null references creators(id),
  shopify_order_id text not null unique,
  order_name text not null,
  order_created_at timestamptz not null,
  discount_code text,
  attribution text not null,
  currency text not null default 'USD',
  gross_subtotal_cents integer not null,
  net_subtotal_cents integer not null,
  commission_cents integer not null,
  status text not null,
  financial_status text,
  cancelled boolean not null default false,
  payout_id text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists affiliate_orders_creator_idx on affiliate_orders (creator_id, order_created_at desc);
create index if not exists affiliate_orders_status_idx on affiliate_orders (status);

create table if not exists payouts (
  id text primary key,
  creator_id text not null references creators(id),
  amount_cents integer not null,
  currency text not null default 'USD',
  method text,
  destination_email text,
  reference_note text,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists payouts_creator_idx on payouts (creator_id, paid_at desc);

create table if not exists shopify_webhook_events (
  id text primary key,
  topic text not null,
  received_at timestamptz not null default now()
);
