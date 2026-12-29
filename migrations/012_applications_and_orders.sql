alter table creators alter column address_line drop not null;
alter table creators alter column address_line set default '';

alter table gift_orders add column if not exists shopify_order_id text;

create index if not exists gift_orders_shopify_order_id_idx
  on gift_orders (shopify_order_id)
  where shopify_order_id is not null;

create index if not exists gift_orders_shopify_order_ref_idx
  on gift_orders (shopify_order_ref)
  where shopify_order_ref is not null;
