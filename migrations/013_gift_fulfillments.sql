alter table gift_orders add column if not exists fulfillments_json jsonb;
alter table gift_orders add column if not exists fulfillment_synced_at timestamptz;
