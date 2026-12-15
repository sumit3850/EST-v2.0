-- EST v3 preview — monthly case and rainfall data (shown beside vector indices).
-- Run once in the Supabase SQL Editor (safe to re-run).
create table if not exists public.monthly_data (
  id            bigint generated always as identity primary key,
  month         text not null,            -- 'YYYY-MM'
  district      text not null,            -- district name, or 'All districts'
  dengue_cases  integer,
  malaria_pv    integer,
  malaria_pf    integer,
  rainfall_mm   numeric,
  source        text,
  updated_at    timestamptz not null default now(),
  unique (month, district)
);
alter table public.monthly_data enable row level security;
drop policy if exists monthly_data_all on public.monthly_data;
create policy monthly_data_all on public.monthly_data for all using (true) with check (true);
grant select, insert, update, delete on public.monthly_data to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
