-- ═══════════════════════════════════════════════════════════════════════
-- EST v2.0 · schema v13b · TRAP KIND, LIGHT-TRAP READINGS, EARLY-WARNING ALERTS
-- ═══════════════════════════════════════════════════════════════════════
-- The v13 file was run before these three parts were added to it. This file
-- adds only what is missing; it is safe to re-run, and re-running the full
-- v13 file would do the same.
--   ovitraps.kind         'ovitrap' or 'light' (UV light trap) — the trap module
--   lighttrap_readings    one row per light trap per night: mosquitoes by genus
--   ews_alerts            early-warning cells on alert / watch, written by the
--                         dashboard so the phones can show a badge
-- Undo: supabase-schema-v13-vector-sections-undo.sql removes all of v13.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.ovitraps add column if not exists kind text not null default 'ovitrap';

create table if not exists public.lighttrap_readings (
  id          uuid primary key default gen_random_uuid(),
  trap_code   text not null,
  district    text,
  locality    text,
  trap_date   date not null,
  hours       double precision not null default 12 check (hours > 0),
  anopheles   integer not null default 0 check (anopheles >= 0),
  culex       integer not null default 0 check (culex >= 0),
  aedes       integer not null default 0 check (aedes >= 0),
  other       integer not null default 0 check (other >= 0),
  total       integer not null default 0 check (total >= 0),
  remark      text,
  read_by     text,
  local_id    text,
  created_at  timestamptz not null default now(),
  unique (local_id)
);
revoke all on public.lighttrap_readings from anon;
grant select, insert, update, delete on public.lighttrap_readings to authenticated;
alter table public.lighttrap_readings enable row level security;
drop policy if exists "lighttrap_readings: approved read" on public.lighttrap_readings;
drop policy if exists "lighttrap_readings: admin write"   on public.lighttrap_readings;
drop policy if exists "lighttrap_readings: field add"     on public.lighttrap_readings;
create policy "lighttrap_readings: approved read" on public.lighttrap_readings for select to authenticated using (public.is_approved());
create policy "lighttrap_readings: admin write"   on public.lighttrap_readings for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "lighttrap_readings: field add"     on public.lighttrap_readings for insert to authenticated with check (public.is_approved());

-- rows added from the field carry the login that added them (same function as v13, extended to the light-trap table)
create or replace function public.stamp_created_by()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if tg_table_name in ('ovitrap_readings','lighttrap_readings') then new.read_by := coalesce(public.my_username(), new.read_by);
    elsif tg_table_name in ('site_observations') then new.observed_by := coalesce(public.my_username(), new.observed_by);
    else new.created_by := coalesce(public.my_username(), new.created_by); end if;
  end if;
  return new;
end $$;
drop trigger if exists stamp_created_by on public.lighttrap_readings;
create trigger stamp_created_by before insert on public.lighttrap_readings for each row execute procedure public.stamp_created_by();

create table if not exists public.ews_alerts (
  id            uuid primary key default gen_random_uuid(),
  cell          text not null,
  vector        text not null check (vector in ('aedes','anopheles','culex')),
  district      text,
  locality      text,
  score         integer not null,
  level         text not null check (level in ('alert','watch')),
  n             integer,
  positivity    double precision,
  cases         integer,
  lat           double precision,
  lng           double precision,
  computed_at   timestamptz not null default now(),
  computed_by   text,
  unique (cell, vector)
);
revoke all on public.ews_alerts from anon;
grant select, insert, update, delete on public.ews_alerts to authenticated;
alter table public.ews_alerts enable row level security;
drop policy if exists "ews_alerts: approved read" on public.ews_alerts;
drop policy if exists "ews_alerts: admin write"   on public.ews_alerts;
create policy "ews_alerts: approved read" on public.ews_alerts for select to authenticated using (public.is_approved());
create policy "ews_alerts: admin write"   on public.ews_alerts for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- audit (v10 trigger; skipped cleanly if v10 was never run)
do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'est_audit') then
    execute 'drop trigger if exists est_audit on public.lighttrap_readings';
    execute 'create trigger est_audit after insert or update or delete on public.lighttrap_readings for each row execute procedure public.est_audit()';
    execute 'drop trigger if exists est_audit on public.ews_alerts';
    execute 'create trigger est_audit after insert or update or delete on public.ews_alerts for each row execute procedure public.est_audit()';
  end if;
end $$;

select 'v13b traps and alerts applied' as result;
