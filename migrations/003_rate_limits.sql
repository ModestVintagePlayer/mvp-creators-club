create table if not exists rate_limits (
  key text primary key,
  count integer not null,
  window_start timestamptz not null
);
