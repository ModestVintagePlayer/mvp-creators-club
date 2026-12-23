import { sqlOne } from "./db";

export async function takeRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  const row = await sqlOne<{ count: number }>(
    `insert into rate_limits (key, count, window_start)
     values ($1, 1, now())
     on conflict (key) do update set
       count = case
         when rate_limits.window_start <= now() - ($2::int * interval '1 second') then 1
         else rate_limits.count + 1
       end,
       window_start = case
         when rate_limits.window_start <= now() - ($2::int * interval '1 second') then now()
         else rate_limits.window_start
       end
     returning count`,
    [key, windowSeconds],
  );
  return Number(row?.count || 0) <= limit;
}
