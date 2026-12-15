-- EST v3 preview — alert thresholds, re-survey schedule and intervention log.
-- Run once in the Supabase SQL Editor (safe to re-run). Nothing here touches the
-- survey tables or the sync code; the live app keeps working without it.

-- 1. Alert thresholds (one row per index; idx = 'RESURVEY' stores re-survey days
--    in moderate = days after a moderate alert, high = days after a high alert)
create table if not exists public.thresholds (
  idx        text primary key,
  moderate   numeric not null,
  high       numeric not null,
  updated_at timestamptz not null default now()
);
insert into public.thresholds (idx, moderate, high) values
  ('HI', 1, 10), ('CI', 1, 10), ('BI', 1, 50), ('PI', 1, 5), ('PMHD', 1, 5), ('RESURVEY', 14, 7)
on conflict (idx) do nothing;

-- 2. Re-surveys scheduled from an alert
create table if not exists public.resurveys (
  id          bigint generated always as identity primary key,
  locality    text not null,
  district    text,
  due_date    date not null,
  reason      text,
  assigned_to text,
  status      text not null default 'planned',   -- planned | done | cancelled
  created_by  text,
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index if not exists resurveys_due_idx on public.resurveys (status, due_date);

-- 3. Intervention log with indices captured before the action
create table if not exists public.interventions (
  id         bigint generated always as identity primary key,
  type       text not null,          -- source_reduction | larvicide | fogging | gambusia | irs | other
  date       date not null,
  district   text,
  locality   text not null,
  done_by    text,
  quantity   text,
  details    text,
  before     jsonb,                  -- {HI, CI, BI, n} from the 30 days before
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists interventions_loc_idx on public.interventions (locality, date desc);

-- 4. Access: signed-in users read; signed-in users write (matches the open RLS used
--    by the survey tables today). Tighten to admins later with the PART E lockdown.
alter table public.thresholds    enable row level security;
alter table public.resurveys     enable row level security;
alter table public.interventions enable row level security;

drop policy if exists thresholds_all    on public.thresholds;
drop policy if exists resurveys_all     on public.resurveys;
drop policy if exists interventions_all on public.interventions;
create policy thresholds_all    on public.thresholds    for all using (true) with check (true);
create policy resurveys_all     on public.resurveys     for all using (true) with check (true);
create policy interventions_all on public.interventions for all using (true) with check (true);

grant select, insert, update, delete on public.thresholds, public.resurveys, public.interventions to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
