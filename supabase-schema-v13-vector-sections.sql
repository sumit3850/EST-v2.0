-- ═══════════════════════════════════════════════════════════════════════
-- EST v2.0 · schema v13 · MASTER LOCALITIES, OVITRAPS, FOLLOW-UPS,
--                         BREEDING-SITE REGISTER, CASE DISEASES BY VECTOR
-- ═══════════════════════════════════════════════════════════════════════
-- New tables:
--   localities_master   the official locality list: district, name, PHC/zone,
--                       household count (for the coverage meter), map point.
--                       The field app's locality drop-down and the dashboard's
--                       case form read it; admins add rows. Old free-typed names
--                       are mapped to it through locality_aliases (v6) by an admin.
--   ovitraps            fixed trap points (code, kind = ovitrap or UV light trap,
--                       GPS, locality) of the trap module
--   ovitrap_readings    one row per ovitrap per reading week: eggs, positive
--   lighttrap_readings  one row per light trap per night: mosquitoes by genus
--   followups           7-day revisit tasks for positive houses (and other
--                       follow-ups later): due date, assigned worker, status,
--                       the survey that created it and the one that closed it
--   breeding_sites      permanent register of wells, ponds, tanks, drains,
--                       channels, streams…: type, GPS, locality, approx size,
--                       permanent or seasonal
--   ews_alerts          early-warning cells on alert / watch, written by the
--                       dashboard; the phones read them for the worker's area
--   site_observations   one row per registered site per survey: dips, larvae,
--                       pupae, positive, genus seen (An. / Cx. / mixed),
--                       larvivorous fish present, fish introduced today (number),
--                       other control (larvicide / source reduction / none)
-- Changed: cases.disease now also allows 'filaria' and 'je' (Culex section).
--
-- Access (follows the v10 lock-down):
--   anon                 nothing
--   signed-in, approved  read everything here; add ovitraps, readings, sites,
--                        observations and follow-ups (stamped with their login);
--                        close follow-ups assigned to them
--   admin                everything, including the master list and households
--   audit_log            every change is written by the v10 trigger
--
-- Run after v12. Safe to re-run. Undo: supabase-schema-v13-vector-sections-undo.sql
-- ═══════════════════════════════════════════════════════════════════════

-- ── cases: diseases of the Culex section ───────────────────────────────
alter table public.cases drop constraint if exists cases_disease_check;
alter table public.cases add constraint cases_disease_check check (disease in ('dengue','chikungunya','malaria','filaria','je','other'));

-- ── tables ──────────────────────────────────────────────────────────────
create table if not exists public.localities_master (
  id          uuid primary key default gen_random_uuid(),
  district    text not null,
  name        text not null,
  zone        text,                                  -- PHC / zone
  households  integer check (households is null or households >= 0),
  lat         double precision,
  lng         double precision,
  active      boolean not null default true,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (district, name)
);

create table if not exists public.ovitraps (
  id          uuid primary key default gen_random_uuid(),
  trap_code   text not null,
  district    text,
  locality    text,
  lat         double precision,
  lng         double precision,
  active      boolean not null default true,
  created_by  text,
  created_at  timestamptz not null default now(),
  unique (trap_code)
);
alter table public.ovitraps add column if not exists kind text not null default 'ovitrap';  -- 'ovitrap' or 'light' (UV light trap)
-- UV light trap: one row per trap per night, mosquitoes by genus (the trap module, separate from the larval survey)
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
create table if not exists public.ovitrap_readings (
  id          uuid primary key default gen_random_uuid(),
  trap_id     uuid references public.ovitraps(id) on delete cascade,
  trap_code   text,
  district    text,
  locality    text,
  week_start  date not null,                         -- Monday of the reading week
  read_date   date,
  eggs        integer not null default 0 check (eggs >= 0),
  positive    boolean not null default false,
  survey_id   text,                                  -- larval survey (local id) the reading was taken in
  read_by     text,
  local_id    text,
  created_at  timestamptz not null default now(),
  unique (local_id)
);

create table if not exists public.followups (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null default 'house_revisit' check (kind in ('house_revisit','site_revisit','other')),
  vector          text not null default 'aedes' check (vector in ('aedes','anopheles','culex','other')),
  district        text,
  locality        text,
  house_no        text,
  lat             double precision,
  lng             double precision,
  from_survey_id  text,                              -- survey that found the positive
  assigned_to     text,
  due_at          timestamptz not null,
  status          text not null default 'pending' check (status in ('pending','done','cancelled')),
  done_survey_id  text,
  done_by         text,
  done_at         timestamptz,
  local_id        text,
  created_by      text,
  created_at      timestamptz not null default now(),
  unique (local_id)
);
create index if not exists followups_assigned_idx on public.followups (upper(assigned_to), status);

create table if not exists public.breeding_sites (
  id          uuid primary key default gen_random_uuid(),
  site_code   text not null,
  site_type   text not null check (site_type in ('well','pond','tank','drain','channel','stream','pit','other')),
  district    text,
  locality    text,
  lat         double precision,
  lng         double precision,
  size_text   text,                                  -- approx size, free text (e.g. 3 x 4 m, 20 m stretch)
  permanence  text not null default 'permanent' check (permanence in ('permanent','seasonal')),
  active      boolean not null default true,
  created_by  text,
  local_id    text,
  created_at  timestamptz not null default now(),
  unique (local_id)
);
create table if not exists public.site_observations (
  id              uuid primary key default gen_random_uuid(),
  site_id         uuid references public.breeding_sites(id) on delete set null,
  site_code       text,
  district        text,
  locality        text,
  obs_date        date not null,
  survey_id       text,
  dips            integer not null default 0 check (dips >= 0),
  larvae          integer not null default 0 check (larvae >= 0),
  pupae           integer not null default 0 check (pupae >= 0),
  positive        boolean not null default false,
  genus           text not null default 'mixed' check (genus in ('anopheles','culex','mixed','none')),
  fish            text not null default 'none' check (fish in ('none','gambusia','native','other')),
  fish_species    text,
  fish_introduced boolean not null default false,
  fish_number     integer check (fish_number is null or fish_number >= 0),
  control         text not null default 'none' check (control in ('none','larvicide','source_reduction')),
  remark          text,
  lat             double precision,
  lng             double precision,
  observed_by     text,
  local_id        text,
  created_at      timestamptz not null default now(),
  unique (local_id)
);
create index if not exists site_observations_site_idx on public.site_observations (site_id, obs_date desc);

-- early-warning cells on alert or watch, published by the dashboard so the phones can show a badge for the worker's area
create table if not exists public.ews_alerts (
  id            uuid primary key default gen_random_uuid(),
  cell          text not null,                          -- grid cell key (~200 m)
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

-- ── privileges ──────────────────────────────────────────────────────────
revoke all on public.localities_master, public.ovitraps, public.ovitrap_readings, public.lighttrap_readings, public.followups, public.breeding_sites, public.site_observations from anon;
grant select, insert, update, delete on public.localities_master, public.ovitraps, public.ovitrap_readings, public.lighttrap_readings, public.followups, public.breeding_sites, public.site_observations to authenticated;

-- ── row level security ──────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['localities_master','ovitraps','ovitrap_readings','lighttrap_readings','followups','breeding_sites','site_observations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s: approved read" on public.%I', t, t);
    execute format('drop policy if exists "%s: admin write"   on public.%I', t, t);
    execute format('drop policy if exists "%s: field add"     on public.%I', t, t);
    execute format('drop policy if exists "%s: field close"   on public.%I', t, t);
    execute format('create policy "%s: approved read" on public.%I for select to authenticated using (public.is_approved())', t, t);
    execute format('create policy "%s: admin write" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
  end loop;
  -- field logins add traps, readings, sites, observations and follow-ups
  foreach t in array array['ovitraps','ovitrap_readings','lighttrap_readings','followups','breeding_sites','site_observations'] loop
    execute format('create policy "%s: field add" on public.%I for insert to authenticated with check (public.is_approved())', t, t);
  end loop;
end $$;
-- a field login may close a follow-up assigned to them (status, done survey, done by / at only)
create policy "followups: field close" on public.followups for update to authenticated
  using (public.is_approved() and upper(coalesce(assigned_to, '')) = upper(coalesce(public.my_username(), '')))
  with check (public.is_approved());

create or replace function public.guard_followup_edit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  if new.kind is distinct from old.kind or new.vector is distinct from old.vector or new.district is distinct from old.district
     or new.locality is distinct from old.locality or new.house_no is distinct from old.house_no or new.lat is distinct from old.lat
     or new.lng is distinct from old.lng or new.from_survey_id is distinct from old.from_survey_id or new.assigned_to is distinct from old.assigned_to
     or new.due_at is distinct from old.due_at or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'field logins may only close the follow-up';
  end if;
  if new.status = 'cancelled' then raise exception 'only an admin may cancel a follow-up'; end if;
  if new.status = 'done' then new.done_by := coalesce(public.my_username(), new.done_by); new.done_at := coalesce(new.done_at, now()); end if;
  return new;
end $$;
drop trigger if exists guard_followup_edit on public.followups;
create trigger guard_followup_edit before update on public.followups for each row execute procedure public.guard_followup_edit();

-- rows added from the field carry the login that added them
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
do $$
declare t text;
begin
  foreach t in array array['ovitraps','ovitrap_readings','lighttrap_readings','followups','breeding_sites','site_observations'] loop
    execute format('drop trigger if exists stamp_created_by on public.%I', t);
    execute format('create trigger stamp_created_by before insert on public.%I for each row execute procedure public.stamp_created_by()', t);
  end loop;
end $$;

-- ── audit (v10 trigger; skipped cleanly if v10 was never run) ──
do $$
declare t text;
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'est_audit') then
    foreach t in array array['localities_master','ovitraps','ovitrap_readings','lighttrap_readings','followups','breeding_sites','site_observations'] loop
      execute format('drop trigger if exists est_audit on public.%I', t);
      execute format('create trigger est_audit after insert or update or delete on public.%I for each row execute procedure public.est_audit()', t);
    end loop;
  end if;
end $$;

-- ── seed the master list from the localities already surveyed (only when empty) ──
-- Each distinct (district, locality) spelling in the surveys becomes a row; the admin
-- then tidies the list on the dashboard (Localities page) and maps old spellings.
do $$
begin
  if not exists (select 1 from public.localities_master) then
    insert into public.localities_master (district, name, created_by)
    select distinct coalesce(nullif(trim(district), ''), 'Unknown'), trim(location), 'seed'
    from (
      select district, location from public.larval_surveys
      union all select district, location from public.adult_surveys
      union all select district, location from public.manual_larval_surveys
      union all select district, location from public.manual_adult_surveys
    ) s
    where coalesce(trim(location), '') <> ''
    on conflict (district, name) do nothing;
  end if;
end $$;

select 'v13 vector sections applied' as result;
