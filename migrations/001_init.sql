create table if not exists app_kv (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists creators (
  id text primary key,
  email text not null unique,
  full_name text not null,
  sports text[] not null default '{}',
  instagram text,
  tiktok text,
  youtube text,
  content_links text,
  notes text,
  glove_size text,
  glove_weight text,
  glove_hand text,
  address_line text not null,
  city text,
  region text,
  postcode text,
  country text not null,
  stage text not null,
  stage1_product_id text,
  stage1_product_title text,
  stage2_product_id text,
  stage2_product_title text,
  paid_duration_months integer,
  paid_retainer_terms text,
  handle text,
  location_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  declined_at timestamptz
);

create table if not exists magic_links (
  id text primary key,
  creator_id text not null references creators(id),
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id text primary key,
  kind text not null,
  creator_id text references creators(id),
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists contracts (
  id text primary key,
  creator_id text not null references creators(id),
  kind text not null,
  title text not null,
  reference text not null,
  status text not null,
  body_html text not null,
  signed_name text,
  signed_at timestamptz,
  signed_ip text,
  signed_user_agent text,
  retainer_terms text,
  duration_months integer,
  created_at timestamptz not null default now()
);

create table if not exists gift_orders (
  id text primary key,
  creator_id text not null references creators(id),
  stage text not null,
  product_id text not null,
  product_title text not null,
  product_image text,
  shopify_variant_id text,
  shopify_draft_id text,
  shopify_order_ref text,
  status text not null,
  tracking_number text,
  tracking_url text,
  shipping_address text,
  mode text not null,
  created_at timestamptz not null default now(),
  shipped_at timestamptz,
  delivered_at timestamptz
);

create table if not exists content_uploads (
  id text primary key,
  creator_id text not null references creators(id),
  stage text not null,
  kind text not null,
  title text not null,
  filename text not null,
  mime_type text not null,
  byte_size integer not null,
  storage text not null,
  asset_path text,
  bytes bytea,
  status text not null,
  review_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists email_log (
  id text primary key,
  template text not null,
  recipient text not null,
  subject text not null,
  body_html text not null,
  body_text text not null,
  status text not null,
  provider text not null,
  error text,
  creator_id text,
  created_at timestamptz not null default now()
);

create index if not exists creators_stage_idx on creators (stage);
create index if not exists creators_email_idx on creators (email);
create index if not exists gift_orders_creator_idx on gift_orders (creator_id);
create index if not exists content_uploads_creator_idx on content_uploads (creator_id);
create index if not exists contracts_creator_idx on contracts (creator_id);
create index if not exists email_log_created_idx on email_log (created_at desc);
