alter table creators add column if not exists stage1_bag_json text;
alter table gift_orders add column if not exists bag_json text;
