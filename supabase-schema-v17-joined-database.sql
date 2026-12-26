-- EST v2.0 · schema v17 · stage 1 of the redesign: the joined database, patient details locked
-- Run in Supabase → SQL editor, ONCE, after a backup. Undo: supabase-schema-v17-joined-database-undo.sql
--
-- WHAT IT DOES
--   1. New tables beside the old ones: places (district, zone, locality, 200 m square), visits (who,
--      where, when, minutes, km, vector, reason), visit_people, houses_checked (houses and dip sites),
--      containers, adult_catches. A nullable visit_id is added to ovitrap_readings, lighttrap_readings,
--      interventions, response_tasks, followups and house_rechecks so they can point at a visit.
--   2. Every past survey is copied across (est_file_all). From now on a trigger files each new upload by
--      itself, so phones running today's app keep working unchanged. Filing can never block an upload:
--      any problem is logged as a warning and the survey row is still saved.
--   3. The four survey tables are not edited and nothing is deleted from them.
--   4. est_check_totals() compares old and new totals (surveys, houses, containers, positives) per table.
--      est_unplaced_visits lists visits that could not be placed (no GPS and no known locality name).
--   5. Patient name and phone move to case_patient, readable only by admins and the worker assigned to
--      that case. The columns on cases stay, so the live app and console keep writing to them, but a
--      trigger moves every value into the locked table at once and leaves the open columns empty.
--
-- WHAT LIVE (3.0.106) LOSES AFTER THIS RUNS
--   · The live console and live app no longer SHOW patient name and phone (the open columns are empty).
--     Entering them still works everywhere and lands in the locked table. The preview (3.0.112 and later)
--     reads the locked table. Nothing else on live changes: uploads, cases, tasks, traps all behave as before.
--
-- ACCESS
--   Supabase grants anon and every signed-in login full rights on anything new by default. This file takes
--   that back: anon can read nothing and call nothing new; a signed-in approved login can read the visit
--   tables and the unplaced list, write nothing in them, and call only est_check_totals() and
--   est_refile_all(), both of which refuse anyone who is not an admin. The filing and locking triggers run
--   as the database owner, so uploads from today's live app still file themselves. A direct database session
--   such as the SQL editor counts as admin (the API always connects as the "authenticator" role), so this
--   file runs there as it is and the two checks can be called from there by hand.
--
-- Needs: is_admin(), is_approved(), my_username() (v10 / v12). Safe to run again: everything is "if not exists"
-- or "create or replace", and est_file_all() re-files cleanly.

create extension if not exists pgcrypto;

-- ── helpers ──────────────────────────────────────────────────────────────
create or replace function public.est_norm(t text) returns text language sql immutable as $$
  select nullif(regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]+', ' ', 'g'), '') $$;

create or replace function public.est_grid_cell(p_lat double precision, p_lng double precision, p_metres double precision default 200)
returns text language sql immutable as $$
  select case when p_lat is null or p_lng is null or p_lat = 0 or p_lng = 0 then null
         else floor(p_lat * 111320 / p_metres)::text || ':' || floor(p_lng * 111320 * cos(radians(p_lat)) / p_metres)::text end $$;

create or replace function public.est_dist_m(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(power(sin(radians(b_lat - a_lat) / 2), 2) + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2))) $$;

create or replace function public.est_num(j jsonb, k text) returns numeric language sql immutable as $$
  select case when j is null or j->k is null or jsonb_typeof(j->k) = 'null' then null
              when jsonb_typeof(j->k) = 'number' then (j->>k)::numeric
              when j->>k ~ '^-?[0-9]+(\.[0-9]+)?$' then (j->>k)::numeric else null end $$;

create or replace function public.est_arr(j jsonb, k text) returns jsonb language sql immutable as $$
  select case when j is not null and jsonb_typeof(j->k) = 'array' then j->k else '[]'::jsonb end $$;

-- an admin login through the API, or a direct database session such as the SQL editor
-- (every API request runs as the "authenticator" role switched to anon / authenticated; a direct session never does)
create or replace function public.est_api_admin() returns boolean language sql stable as $$
  select public.is_admin() or session_user <> 'authenticator' $$;

create or replace function public.est_date(t text) returns date language plpgsql immutable as $$
begin
  if t is null or t = '' then return null; end if;
  if t ~ '^\d{2}-\d{2}-\d{4}' then return to_date(substr(t, 1, 10), 'DD-MM-YYYY'); end if;
  if t ~ '^\d{4}-\d{2}-\d{2}' then return substr(t, 1, 10)::date; end if;
  return null;
exception when others then return null;
end $$;

-- ── 1. places: the master list plus every spelling joined to it ──────────
create table if not exists public.places (
  id          uuid primary key default gen_random_uuid(),
  district    text not null,
  zone        text,
  locality    text not null,
  name_norm   text not null,
  lat         double precision,
  lng         double precision,
  grid_cell   text,
  households  integer,
  master_id   uuid,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (district, name_norm)
);
create table if not exists public.place_names (
  id         bigserial primary key,
  place_id   uuid not null references public.places(id) on delete cascade,
  district   text not null,
  name_norm  text not null,
  source     text not null default 'master',           -- master | alias | survey
  unique (district, name_norm)
);

create or replace function public.est_refresh_places() returns integer language plpgsql security definer set search_path = public as $$
declare n integer := 0; r record;
begin
  -- master list
  for r in select * from public.localities_master loop
    insert into public.places (district, zone, locality, name_norm, lat, lng, grid_cell, households, master_id, active)
    values (r.district, r.zone, r.name, coalesce(public.est_norm(r.name), lower(r.name)), r.lat, r.lng, public.est_grid_cell(r.lat, r.lng), r.households, r.id, coalesce(r.active, true))
    on conflict (district, name_norm) do update set zone = excluded.zone, lat = coalesce(excluded.lat, places.lat), lng = coalesce(excluded.lng, places.lng),
      grid_cell = coalesce(excluded.grid_cell, places.grid_cell), households = coalesce(excluded.households, places.households), master_id = excluded.master_id, active = excluded.active;
    n := n + 1;
  end loop;
  insert into public.place_names (place_id, district, name_norm, source)
    select p.id, p.district, p.name_norm, 'master' from public.places p on conflict (district, name_norm) do nothing;
  -- spellings joined by an admin (locality_aliases: alias → canonical)
  if to_regclass('public.locality_aliases') is not null then
    insert into public.place_names (place_id, district, name_norm, source)
      select p.id, a.district, public.est_norm(a.alias), 'alias'
        from public.locality_aliases a join public.places p on p.district = a.district and p.name_norm = public.est_norm(a.canonical)
       where public.est_norm(a.alias) is not null
      on conflict (district, name_norm) do nothing;
  end if;
  return n;
end $$;

-- the place for a survey: typed locality first (same district, then any district), then the nearest known point within 1.5 km
create or replace function public.est_place_for(p_district text, p_locality text, p_lat double precision, p_lng double precision)
returns uuid language plpgsql stable as $$
declare nn text := public.est_norm(p_locality); pid uuid;
begin
  if nn is not null then
    select place_id into pid from public.place_names where name_norm = nn and district = p_district limit 1;
    if pid is null then select place_id into pid from public.place_names where name_norm = nn limit 1; end if;
    if pid is null then select id into pid from public.places where name_norm like nn || '%' and district = p_district order by length(name_norm) limit 1; end if;
  end if;
  if pid is null and p_lat is not null and p_lng is not null and p_lat <> 0 then
    select id into pid from public.places where lat is not null and public.est_dist_m(lat, lng, p_lat, p_lng) <= 1500
     order by public.est_dist_m(lat, lng, p_lat, p_lng) limit 1;
  end if;
  return pid;
end $$;

-- ── 2. the visit and what was found on it ────────────────────────────────
create table if not exists public.visits (
  id               uuid primary key default gen_random_uuid(),
  source_table     text not null,                      -- larval_surveys | adult_surveys | manual_larval_surveys | manual_adult_surveys
  source_id        bigint not null,
  source_local_id  text,
  kind             text not null,                      -- larval | adult | manual_larval | manual_adult
  vector           text,                               -- the main vector of the visit: aedes | anopheles | culex | other
  vectors          text[] not null default '{}',       -- every vector found on the visit, e.g. {anopheles,aedes} for a mixed catch
  aedes_adults     integer not null default 0,         -- adult catch by genus, from the species breakdown
  anopheles_adults integer not null default 0,
  culex_adults     integer not null default 0,
  other_adults     integer not null default 0,
  anopheles_larvae integer not null default 0,         -- larvae + pupae from Anopheles dip sites (or the manual entry's Anopheles count)
  culex_larvae     integer not null default 0,         -- … from Culex dip sites
  mixed_larvae     integer not null default 0,         -- … from dip sites marked mixed
  method           text,                               -- larval: aedes / ancx · adult: resting / hlc / …
  username         text,                               -- login that saved the survey (lead person)
  visit_date       date,
  started_at       timestamptz,
  ended_at         timestamptz,
  minutes          numeric,
  km               numeric,
  place_id         uuid references public.places(id) on delete set null,
  district         text,
  zone             text,
  locality_typed   text,
  lat              double precision,
  lng              double precision,
  gps_accuracy     double precision,
  grid_cell        text,
  reason           text not null default 'routine',    -- routine | case | revisit | resurvey
  case_id          uuid,
  task_id          text,
  revisit_of       text,
  houses_examined  integer not null default 0,
  houses_positive  integer not null default 0,
  houses_skipped   integer not null default 0,
  containers       integer not null default 0,
  containers_positive integer not null default 0,
  pupal_containers integer not null default 0,
  dip_sites        integer not null default 0,
  dips             integer not null default 0,
  larvae           integer not null default 0,
  pupae            integer not null default 0,
  man_hours        numeric,
  mosquitoes       integer not null default 0,
  dissected        integer not null default 0,
  irregular        integer not null default 0,
  saved_at         timestamptz,
  synced_at        timestamptz,
  filed_at         timestamptz not null default now(),
  unique (source_table, source_id)
);
do $$ begin  -- columns added after the first draft of this file
  alter table public.visits add column if not exists vectors text[] not null default '{}';
  alter table public.visits add column if not exists aedes_adults integer not null default 0;
  alter table public.visits add column if not exists anopheles_adults integer not null default 0;
  alter table public.visits add column if not exists culex_adults integer not null default 0;
  alter table public.visits add column if not exists other_adults integer not null default 0;
  alter table public.visits add column if not exists anopheles_larvae integer not null default 0;
  alter table public.visits add column if not exists culex_larvae integer not null default 0;
  alter table public.visits add column if not exists mixed_larvae integer not null default 0;
end $$;
create index if not exists visits_date_idx on public.visits (visit_date desc);
create index if not exists visits_user_idx on public.visits (upper(username), visit_date desc);
create index if not exists visits_place_idx on public.visits (place_id);
create index if not exists visits_cell_idx on public.visits (grid_cell);
create index if not exists visits_local_idx on public.visits (source_local_id);

create table if not exists public.visit_people (
  visit_id   uuid not null references public.visits(id) on delete cascade,
  username   text not null,                            -- login, staff ID or typed name as tagged on the phone
  role_on_visit text not null default 'lead',          -- lead | helper
  houses     integer not null default 0,
  primary key (visit_id, username)
);

create table if not exists public.houses_checked (
  id             bigserial primary key,
  visit_id       uuid not null references public.visits(id) on delete cascade,
  kind           text not null default 'house',        -- house | site (dip site)
  seq            integer,
  house_no       text,
  checked_by     text,
  rooms          integer,
  start_time     text,
  end_time       text,
  hours          numeric,
  containers     integer not null default 0,
  containers_positive integer not null default 0,
  pupal_containers integer not null default 0,
  positive       boolean not null default false,
  skipped        boolean not null default false,
  skip_reason    text,
  dips           integer not null default 0,
  larvae         integer not null default 0,
  pupae          integer not null default 0,
  genus          text,
  mosquitoes     integer not null default 0,
  lat            double precision,
  lng            double precision,
  gps_accuracy   double precision,
  grid_cell      text,
  remarks        text
);
create index if not exists houses_visit_idx on public.houses_checked (visit_id);
create index if not exists houses_cell_idx on public.houses_checked (grid_cell);

create table if not exists public.containers (
  id         bigserial primary key,
  visit_id   uuid not null references public.visits(id) on delete cascade,
  house_id   bigint references public.houses_checked(id) on delete cascade,
  type       text,
  examined   integer not null default 0,
  positive   integer not null default 0,
  pupae      integer not null default 0
);
create index if not exists containers_visit_idx on public.containers (visit_id);

create table if not exists public.adult_catches (
  id         bigserial primary key,
  visit_id   uuid not null references public.visits(id) on delete cascade,
  house_id   bigint references public.houses_checked(id) on delete cascade,
  species    text,
  genus      text,                                     -- as recorded, upper case (ANOPHELES, AEDES, CULEX, ARMIGERES …)
  vector     text,                                     -- aedes | anopheles | culex | other
  indoor     integer not null default 0,
  outdoor    integer not null default 0,
  total      integer not null default 0
);
alter table public.adult_catches add column if not exists vector text;
create index if not exists adult_catches_visit_idx on public.adult_catches (visit_id);

-- links from the existing tables to a visit, where one exists
do $$ declare t text; begin
  foreach t in array array['ovitrap_readings','lighttrap_readings','interventions','response_tasks','followups','house_rechecks'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I add column if not exists visit_id uuid references public.visits(id) on delete set null', t);
    end if;
  end loop;
end $$;

-- ── 3. filing one survey record into the joined tables ──────────────────
create or replace function public.est_file_survey(p_table text, p_id bigint, p_username text, p_local_id text, p_created timestamptz, d jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_kind text; v_vector text; v_method text; v_date date; v_lat double precision; v_lng double precision;
  v_minutes numeric; v_km numeric; v_started timestamptz; v_ended timestamptz; v_place uuid; v_reason text := 'routine';
  h jsonb; c jsonb; sp jsonb; hid bigint; i integer := 0; hs integer := 0; hp integer := 0; hskip integer := 0; ct integer := 0; cp integer := 0; pc integer := 0;
  ds integer := 0; dd integer := 0; la integer := 0; pu integer := 0; mosq integer := 0; dis integer := 0; mh numeric; owner text; who text; hpos boolean;
  t0 text; t1 text; hlat double precision; hlng double precision; genus text; tot integer; txt text; mins_from_times numeric;
  v_vectors text[] := '{}'; a_ae integer := 0; a_an integer := 0; a_cx integer := 0; a_ot integer := 0; l_an integer := 0; l_cx integer := 0; l_mx integer := 0;
  s_an boolean := false; s_cx boolean := false; g text; vname text; vec text; n integer;
begin
  if d is null or jsonb_typeof(d) <> 'object' then return null; end if;
  delete from public.visits where source_table = p_table and source_id = p_id;
  v_kind := case p_table when 'larval_surveys' then 'larval' when 'adult_surveys' then 'adult' when 'manual_larval_surveys' then 'manual_larval' else 'manual_adult' end;
  owner := coalesce(nullif(d->>'savedBy', ''), p_username);
  v_date := coalesce(public.est_date(d->>'date'), p_created::date);
  v_lat := public.est_num(d, 'lat'); v_lng := public.est_num(d, 'lng');
  if v_lat = 0 then v_lat := null; end if; if v_lng = 0 then v_lng := null; end if;
  if v_kind in ('larval', 'manual_larval') then
    v_method := coalesce(nullif(d->>'larvalType', ''), case when jsonb_array_length(public.est_arr(d, 'dipSites')) > 0 then 'ancx' else 'aedes' end);
  else
    v_method := coalesce(nullif(d->>'collType', ''), 'resting');
  end if;
  v_vector := null;  -- settled below from what was actually found
  if coalesce(d->>'caseId', '') <> '' or coalesce(d->>'taskId', '') <> '' then v_reason := 'case';
  elsif coalesce(d->>'revisitOf', '') <> '' then v_reason := 'revisit'; end if;
  -- time and distance: the recorded track first, then the first start / last end of the houses
  v_km := public.est_num(d->'track', 'distanceKm');
  v_minutes := public.est_num(d->'track', 'durationSec') / 60.0;
  begin v_started := nullif(d->'track'->>'startTime', '')::timestamptz; v_ended := nullif(d->'track'->>'endTime', '')::timestamptz; exception when others then v_started := null; v_ended := null; end;
  select min(x->>'start'), max(x->>'end') into t0, t1 from jsonb_array_elements(public.est_arr(d, 'houses') || public.est_arr(d, 'dipSites')) x
   where (x->>'start') ~ '^\d{1,2}:\d{2}' and (x->>'end') ~ '^\d{1,2}:\d{2}';
  if t0 is not null and t1 is not null then
    mins_from_times := (split_part(t1, ':', 1)::int * 60 + split_part(t1, ':', 2)::int) - (split_part(t0, ':', 1)::int * 60 + split_part(t0, ':', 2)::int);
    if mins_from_times < 0 then mins_from_times := mins_from_times + 1440; end if;
    if v_minutes is null or v_minutes = 0 then v_minutes := mins_from_times; end if;
    if v_started is null and v_date is not null then v_started := (v_date::text || ' ' || t0)::timestamp at time zone 'Asia/Kolkata'; v_ended := (v_date::text || ' ' || t1)::timestamp at time zone 'Asia/Kolkata'; end if;
  end if;
  if v_started is null then v_started := coalesce(nullif(d->>'savedAt', '')::timestamptz, p_created); end if;
  v_place := public.est_place_for(d->>'district', d->>'location', v_lat, v_lng);
  insert into public.visits (source_table, source_id, source_local_id, kind, vector, method, username, visit_date, started_at, ended_at, minutes, km, place_id, district, zone, locality_typed,
      lat, lng, gps_accuracy, grid_cell, reason, case_id, task_id, revisit_of, man_hours, irregular, saved_at, synced_at)
  values (p_table, p_id, p_local_id, v_kind, v_vector, v_method, owner, v_date, v_started, v_ended, v_minutes, v_km, v_place, d->>'district', d->>'zone', d->>'location',
      v_lat, v_lng, public.est_num(d, 'gpsAccuracy'), public.est_grid_cell(v_lat, v_lng), v_reason,
      case when (d->>'caseId') ~ '^[0-9a-f-]{36}$' then (d->>'caseId')::uuid else null end, nullif(d->>'taskId', ''), nullif(d->>'revisitOf', ''),
      public.est_num(d, 'totalManHours'), jsonb_array_length(public.est_arr(d, 'irregular')),
      (case when (d->>'savedAt') ~ '^\d{4}-' then (d->>'savedAt')::timestamptz end), (case when (d->>'syncedAt') ~ '^\d{4}-' then (d->>'syncedAt')::timestamptz end))
  returning id into v_id;
  -- houses
  for h in select * from jsonb_array_elements(public.est_arr(d, 'houses')) loop
    i := i + 1; hlat := public.est_num(h, 'lat'); hlng := public.est_num(h, 'lng'); if hlat = 0 then hlat := null; end if; if hlng = 0 then hlng := null; end if;
    who := coalesce(nullif(h->>'checked_by', ''), owner);
    if v_kind in ('larval', 'manual_larval') then
      hpos := coalesce((h->>'housePositive')::boolean, false) or coalesce(public.est_num(h, 'positive'), 0) > 0;
      insert into public.houses_checked (visit_id, kind, seq, house_no, checked_by, rooms, start_time, end_time, containers, containers_positive, pupal_containers, positive, lat, lng, gps_accuracy, grid_cell, remarks)
      values (v_id, 'house', i, h->>'houseNo', who, public.est_num(h, 'rooms')::int, nullif(h->>'start', '-'), nullif(h->>'end', '-'), coalesce(public.est_num(h, 'containers'), 0)::int,
              coalesce(public.est_num(h, 'positive'), 0)::int, coalesce(public.est_num(h, 'pupal'), 0)::int, hpos, hlat, hlng, public.est_num(h, 'gpsAccuracy'), public.est_grid_cell(hlat, hlng), nullif(h->>'remarks', ''))
      returning id into hid;
      hs := hs + 1; if hpos then hp := hp + 1; end if; ct := ct + coalesce(public.est_num(h, 'containers'), 0)::int; cp := cp + coalesce(public.est_num(h, 'positive'), 0)::int; pc := pc + coalesce(public.est_num(h, 'pupal'), 0)::int;
      for c in select * from jsonb_array_elements(public.est_arr(h, 'contDetails')) loop
        if coalesce(public.est_num(c, 'examined'), 0) > 0 or coalesce(public.est_num(c, 'positive'), 0) > 0 then
          insert into public.containers (visit_id, house_id, type, examined, positive, pupae)
          values (v_id, hid, c->>'name', coalesce(public.est_num(c, 'examined'), 0)::int, coalesce(public.est_num(c, 'positive'), 0)::int, coalesce(public.est_num(c, 'pupae'), 0)::int);
        end if;
      end loop;
    else
      tot := coalesce(public.est_num(h, 'total'), 0)::int;
      insert into public.houses_checked (visit_id, kind, seq, house_no, checked_by, rooms, start_time, end_time, hours, mosquitoes, lat, lng, gps_accuracy, grid_cell, remarks)
      values (v_id, 'house', i, h->>'houseNo', who, public.est_num(h, 'rooms')::int, nullif(h->>'start', '-'), nullif(h->>'end', '-'), public.est_num(h, 'hours'), tot, hlat, hlng, public.est_num(h, 'gpsAccuracy'), public.est_grid_cell(hlat, hlng), nullif(h->>'remarks', ''))
      returning id into hid;
      hs := hs + 1; mosq := mosq + tot;
    end if;
    insert into public.visit_people (visit_id, username, role_on_visit, houses) values (v_id, who, case when lower(who) = lower(owner) then 'lead' else 'helper' end, 1)
    on conflict (visit_id, username) do update set houses = visit_people.houses + 1;
  end loop;
  -- houses that could not be checked (locked / refused / vacant)
  for h in select * from jsonb_array_elements(public.est_arr(d, 'notChecked')) loop
    i := i + 1; hlat := public.est_num(h, 'lat'); hlng := public.est_num(h, 'lng');
    insert into public.houses_checked (visit_id, kind, seq, house_no, checked_by, skipped, skip_reason, lat, lng, gps_accuracy, grid_cell)
    values (v_id, 'house', i, h->>'houseNo', coalesce(nullif(h->>'checked_by', ''), owner), true, h->>'reason', hlat, hlng, public.est_num(h, 'gpsAccuracy'), public.est_grid_cell(hlat, hlng));
    hskip := hskip + 1;
  end loop;
  -- dip sites
  for h in select * from jsonb_array_elements(public.est_arr(d, 'dipSites')) loop
    i := i + 1; hlat := public.est_num(h, 'lat'); hlng := public.est_num(h, 'lng'); if hlat = 0 then hlat := null; end if; if hlng = 0 then hlng := null; end if;
    insert into public.houses_checked (visit_id, kind, seq, house_no, checked_by, start_time, end_time, dips, larvae, pupae, genus, positive, lat, lng, gps_accuracy, grid_cell, remarks)
    values (v_id, 'site', i, coalesce(h->>'siteNo', h->>'siteCode'), coalesce(nullif(h->>'checked_by', ''), owner), nullif(h->>'start', '-'), nullif(h->>'end', '-'), coalesce(public.est_num(h, 'dips'), 0)::int,
            coalesce(public.est_num(h, 'larvae'), 0)::int, coalesce(public.est_num(h, 'pupae'), 0)::int, h->>'genus', coalesce(public.est_num(h, 'larvae'), 0) + coalesce(public.est_num(h, 'pupae'), 0) > 0,
            hlat, hlng, public.est_num(h, 'gpsAccuracy'), public.est_grid_cell(hlat, hlng), nullif(h->>'remark', ''));
    ds := ds + 1; dd := dd + coalesce(public.est_num(h, 'dips'), 0)::int; la := la + coalesce(public.est_num(h, 'larvae'), 0)::int; pu := pu + coalesce(public.est_num(h, 'pupae'), 0)::int;
    n := (coalesce(public.est_num(h, 'larvae'), 0) + coalesce(public.est_num(h, 'pupae'), 0))::int; g := lower(coalesce(nullif(h->>'genus', ''), 'mixed'));
    if g = 'culex' then s_cx := true; l_cx := l_cx + n; elsif g = 'anopheles' then s_an := true; l_an := l_an + n; else s_an := true; s_cx := true; l_mx := l_mx + n; end if;
  end loop;
  -- adult species breakdown and dissections
  if v_kind in ('adult', 'manual_adult') then
    for sp in select * from jsonb_array_elements(public.est_arr(d, 'speciesBreakdown')) loop
      n := (coalesce(public.est_num(sp, 'indoor'), 0) + coalesce(public.est_num(sp, 'outdoor'), 0))::int;
      if n > 0 then
        g := upper(coalesce(sp->>'genus', '')); vname := lower(coalesce(sp->>'name', ''));
        if g = '' then  -- older records carry the species name only
          if vname ~ '^(an\.|an |anopheles)' then g := 'ANOPHELES'; elsif vname ~ '^(ae\.|ae |aedes|stegomyia)' then g := 'AEDES'; elsif vname ~ '^(cx\.|cx |culex)' then g := 'CULEX'; end if;
        end if;
        if lower(coalesce(sp->>'isCulex', 'false')) = 'true' then g := 'CULEX'; end if;
        vec := case g when 'AEDES' then 'aedes' when 'ANOPHELES' then 'anopheles' when 'CULEX' then 'culex' else 'other' end;
        if vec = 'aedes' then a_ae := a_ae + n; elsif vec = 'anopheles' then a_an := a_an + n; elsif vec = 'culex' then a_cx := a_cx + n; else a_ot := a_ot + n; end if;
        insert into public.adult_catches (visit_id, species, genus, vector, indoor, outdoor, total)
        values (v_id, sp->>'name', nullif(g, ''), vec, coalesce(public.est_num(sp, 'indoor'), 0)::int, coalesce(public.est_num(sp, 'outdoor'), 0)::int, n);
      end if;
    end loop;
    if a_ae + a_an + a_cx + a_ot = 0 then  -- no species breakdown (manual entries, old records): the Culex / non-Culex split is all there is
      a_an := coalesce(public.est_num(d, 'totNonCulex'), 0)::int; a_cx := coalesce(public.est_num(d, 'totCulex'), 0)::int;
      a_ot := greatest(0, coalesce(public.est_num(d, 'totalMosq'), 0)::int - a_an - a_cx);
    end if;
    if mosq = 0 then mosq := coalesce(public.est_num(d, 'totalMosq'), 0)::int; end if;
    dis := coalesce(public.est_num(d, 'dissected'), 0)::int;
  end if;
  -- manual entries carry totals only
  if hs = 0 then hs := coalesce(public.est_num(d, 'housesExamined'), 0)::int; hp := coalesce(public.est_num(d, 'housePositive'), 0)::int; end if;
  if ct = 0 then ct := coalesce(public.est_num(d, 'totalContainers'), 0)::int; cp := coalesce(public.est_num(d, 'totalPositive'), 0)::int; pc := coalesce(public.est_num(d, 'totalPupalContainers'), 0)::int; end if;
  if ds = 0 and dd = 0 then dd := coalesce(public.est_num(d, 'totalDips'), 0)::int; la := coalesce(public.est_num(d, 'totalLarvae'), 0)::int; pu := coalesce(public.est_num(d, 'totalPupae'), 0)::int;
    l_an := (coalesce(public.est_num(d, 'anLarvae'), 0) + coalesce(public.est_num(d, 'anPupae'), 0))::int; l_cx := (coalesce(public.est_num(d, 'cxLarvae'), 0) + coalesce(public.est_num(d, 'cxPupae'), 0))::int;
    s_an := l_an > 0; s_cx := l_cx > 0;
  end if;
  if not exists (select 1 from public.visit_people where visit_id = v_id) then insert into public.visit_people (visit_id, username, role_on_visit, houses) values (v_id, owner, 'lead', hs); end if;
  -- the vectors of the visit: every genus found, and the main one
  if v_kind in ('adult', 'manual_adult') then
    v_vectors := array_remove(array[case when a_an > 0 then 'anopheles' end, case when a_ae > 0 then 'aedes' end, case when a_cx > 0 then 'culex' end, case when a_ot > 0 then 'other' end]::text[], null);
    v_vector := case when a_an + a_ae + a_cx + a_ot = 0 then 'anopheles'  -- nothing caught: an adult collection still targets Anopheles
                     when a_an >= greatest(a_ae, a_cx, a_ot) then 'anopheles' when a_ae >= greatest(a_cx, a_ot) then 'aedes' when a_cx >= a_ot then 'culex' else 'other' end;
  else
    -- a house-to-house container survey is Aedes work; dip sites are Anopheles / Culex work by the genus marked on each site
    v_vectors := array_remove(array[case when hs > 0 or ct > 0 then 'aedes' end, case when s_an then 'anopheles' end, case when s_cx then 'culex' end]::text[], null);
    v_vector := case when v_method = 'ancx' or (hs = 0 and ct = 0 and (s_an or s_cx)) then
                       (case when s_cx and not s_an then 'culex' when s_an and s_cx and l_cx > l_an then 'culex' else 'anopheles' end)
                     else 'aedes' end;
  end if;
  update public.visits set vector = v_vector, vectors = v_vectors, aedes_adults = a_ae, anopheles_adults = a_an, culex_adults = a_cx, other_adults = a_ot,
         anopheles_larvae = l_an, culex_larvae = l_cx, mixed_larvae = l_mx,
         houses_examined = hs, houses_positive = hp, houses_skipped = hskip, containers = ct, containers_positive = cp, pupal_containers = pc,
         dip_sites = ds, dips = dd, larvae = la, pupae = pu, mosquitoes = mosq, dissected = dis where id = v_id;
  return v_id;
end $$;

-- the trigger: file each new or changed upload; never block the upload
create or replace function public.est_file_one() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.est_file_survey(tg_table_name, new.id, new.username, new.local_id, coalesce(new.created_at, now()), new.data);
  exception when others then
    raise warning 'EST filing of % % failed: %', tg_table_name, new.id, sqlerrm;
  end;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['larval_surveys','adult_surveys','manual_larval_surveys','manual_adult_surveys'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_est_file_survey on public.%I', t);
      execute format('create trigger zz_est_file_survey after insert or update of data on public.%I for each row execute function public.est_file_one()', t);
    end if;
  end loop;
end $$;

-- ── 4. copying the past across, linking, checking ───────────────────────
create or replace function public.est_file_all() returns table (source text, filed integer, failed integer) language plpgsql security definer set search_path = public as $$
declare t text; r record; n integer; f integer;
begin
  perform public.est_refresh_places();
  foreach t in array array['larval_surveys','adult_surveys','manual_larval_surveys','manual_adult_surveys'] loop
    n := 0; f := 0;
    if to_regclass('public.' || t) is not null then
      for r in execute format('select id, username, local_id, created_at, data from public.%I order by id', t) loop
        begin perform public.est_file_survey(t, r.id, r.username, r.local_id, coalesce(r.created_at, now()), r.data); n := n + 1;
        exception when others then f := f + 1; raise warning 'EST filing of % % failed: %', t, r.id, sqlerrm; end;
      end loop;
    end if;
    source := t; filed := n; failed := f; return next;
  end loop;
  perform public.est_link_visits();
end $$;

create or replace function public.est_link_visits() returns integer language plpgsql security definer set search_path = public as $$
declare n integer := 0;
begin
  if to_regclass('public.response_tasks') is not null then
    update public.response_tasks t set visit_id = v.id from public.visits v where t.visit_id is null and t.survey_id is not null and v.source_local_id = t.survey_id; get diagnostics n = row_count;
  end if;
  if to_regclass('public.followups') is not null then
    update public.followups f set visit_id = v.id from public.visits v where f.visit_id is null and f.done_survey_id is not null and v.source_local_id = f.done_survey_id;
  end if;
  if to_regclass('public.house_rechecks') is not null then
    update public.house_rechecks h set visit_id = v.id from public.visits v where h.visit_id is null and h.survey_local_id is not null and v.source_local_id = h.survey_local_id;
  end if;
  if to_regclass('public.ovitrap_readings') is not null then
    update public.ovitrap_readings o set visit_id = v.id from public.visits v
     where o.visit_id is null and upper(coalesce(o.assigned_to, o.read_by)) = upper(v.username)
       and coalesce(o.set_date, o.set_at::date, o.read_date) = v.visit_date and public.est_norm(o.locality) = public.est_norm(v.locality_typed);
  end if;
  if to_regclass('public.lighttrap_readings') is not null then
    update public.lighttrap_readings l set visit_id = v.id from public.visits v
     where l.visit_id is null and upper(l.read_by) = upper(v.username) and l.trap_date = v.visit_date and public.est_norm(l.locality) = public.est_norm(v.locality_typed);
  end if;
  if to_regclass('public.interventions') is not null then
    update public.interventions i set visit_id = v.id from public.visits v
     where i.visit_id is null and upper(coalesce(i.done_by, i.created_by)) = upper(v.username) and i.date = v.visit_date and public.est_norm(i.locality) = public.est_norm(v.locality_typed);
  end if;
  return n;
end $$;

-- old against new, per source table
create or replace function public.est_totals() returns table (source text, what text, old_total bigint, new_total bigint, ok boolean) language plpgsql stable security definer set search_path = public as $$
declare t text; q text;
begin
  foreach t in array array['larval_surveys','adult_surveys','manual_larval_surveys','manual_adult_surveys'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    q := format($q$
      with o as (select count(*) n, coalesce(sum(coalesce(public.est_num(data,'housesExamined'), jsonb_array_length(public.est_arr(data,'houses')))),0) h,
                        coalesce(sum(coalesce(public.est_num(data,'totalContainers'),0)),0) c, coalesce(sum(coalesce(public.est_num(data,'housePositive'),0)),0) p,
                        coalesce(sum(coalesce(public.est_num(data,'totalPositive'),0)),0) cp from public.%I),
           n as (select count(*) n, coalesce(sum(houses_examined),0) h, coalesce(sum(containers),0) c, coalesce(sum(houses_positive),0) p, coalesce(sum(containers_positive),0) cp from public.visits where source_table = %L)
      select 'surveys', o.n::bigint, n.n::bigint from o, n union all
      select 'houses', o.h::bigint, n.h::bigint from o, n union all
      select 'containers', o.c::bigint, n.c::bigint from o, n union all
      select 'positive houses', o.p::bigint, n.p::bigint from o, n union all
      select 'positive containers', o.cp::bigint, n.cp::bigint from o, n$q$, t, t);
    for what, old_total, new_total in execute q loop source := t; ok := old_total = new_total; return next; end loop;
  end loop;
end $$;
-- the console's totals check: admins only
create or replace function public.est_check_totals() returns table (source text, what text, old_total bigint, new_total bigint, ok boolean) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_api_admin() then raise exception 'only an admin may check the totals'; end if;
  return query select * from public.est_totals();
end $$;

create or replace view public.est_unplaced_visits with (security_invoker = true) as
  select v.id, v.source_table, v.source_id, v.source_local_id, v.username, v.visit_date, v.district, v.locality_typed, v.houses_examined, v.lat, v.lng
    from public.visits v where v.place_id is null order by v.visit_date desc;
alter view public.est_unplaced_visits set (security_invoker = true);

-- ── 5. patient details locked ────────────────────────────────────────────
create table if not exists public.case_patient (
  case_id      uuid primary key references public.cases(id) on delete cascade,
  patient_name text,
  phone        text,
  updated_at   timestamptz not null default now(),
  updated_by   text
);
alter table public.case_patient enable row level security;
drop policy if exists "case_patient: admin or assigned read"  on public.case_patient;
drop policy if exists "case_patient: admin or assigned write" on public.case_patient;
create policy "case_patient: admin or assigned read" on public.case_patient for select to authenticated
  using (public.is_admin() or exists (select 1 from public.response_tasks t where t.case_id = case_patient.case_id and upper(coalesce(t.assigned_to, '')) = upper(coalesce(public.my_username(), ''))));
create policy "case_patient: admin or assigned write" on public.case_patient for all to authenticated
  using (public.is_admin() or exists (select 1 from public.response_tasks t where t.case_id = case_patient.case_id and upper(coalesce(t.assigned_to, '')) = upper(coalesce(public.my_username(), ''))))
  with check (public.is_admin() or exists (select 1 from public.response_tasks t where t.case_id = case_patient.case_id and upper(coalesce(t.assigned_to, '')) = upper(coalesce(public.my_username(), ''))));

-- every name or phone written to the open columns moves into the locked table at once (live app and console keep writing as before)
create or replace function public.est_lock_patient() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.patient_name is not null or new.phone is not null then
    if tg_op = 'INSERT' then
      -- the case row does not exist yet: stash on the row and let the after-trigger move it
      return new;
    end if;
    insert into public.case_patient (case_id, patient_name, phone, updated_at, updated_by)
    values (new.id, nullif(new.patient_name, ''), nullif(new.phone, ''), now(), coalesce(public.my_username(), new.action_by, new.created_by))
    on conflict (case_id) do update set patient_name = coalesce(nullif(excluded.patient_name, ''), case_patient.patient_name), phone = coalesce(nullif(excluded.phone, ''), case_patient.phone), updated_at = now(), updated_by = excluded.updated_by;
    new.patient_name := null; new.phone := null;
  end if;
  return new;
end $$;
create or replace function public.est_lock_patient_after() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.patient_name is not null or new.phone is not null then
    insert into public.case_patient (case_id, patient_name, phone, updated_at, updated_by)
    values (new.id, nullif(new.patient_name, ''), nullif(new.phone, ''), now(), coalesce(public.my_username(), new.created_by))
    on conflict (case_id) do update set patient_name = coalesce(nullif(excluded.patient_name, ''), case_patient.patient_name), phone = coalesce(nullif(excluded.phone, ''), case_patient.phone), updated_at = now();
    update public.cases set patient_name = null, phone = null where id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists aaa_est_lock_patient on public.cases;
drop trigger if exists aaa_est_lock_patient_after on public.cases;
create trigger aaa_est_lock_patient before update on public.cases for each row execute function public.est_lock_patient();
create trigger aaa_est_lock_patient_after after insert on public.cases for each row execute function public.est_lock_patient_after();

-- move what is already there
insert into public.case_patient (case_id, patient_name, phone, updated_by)
  select id, nullif(patient_name, ''), nullif(phone, ''), 'v17 migration' from public.cases where patient_name is not null or phone is not null
  on conflict (case_id) do update set patient_name = coalesce(excluded.patient_name, case_patient.patient_name), phone = coalesce(excluded.phone, case_patient.phone);
update public.cases set patient_name = null, phone = null where patient_name is not null or phone is not null;

-- ── 6. access ────────────────────────────────────────────────────────────
-- Supabase's default privileges hand anon and authenticated everything on new tables, sequences and functions.
-- Take all of it back first, then grant only what is needed; row security decides the rest.
create or replace function public.est_refile_all() returns table (source text, filed integer, failed integer) language plpgsql security definer set search_path = public as $$
begin
  if not public.est_api_admin() then raise exception 'only an admin may re-file the surveys'; end if;
  return query select * from public.est_file_all();
end $$;

do $$ declare t text; begin
  foreach t in array array['places','place_names','visits','visit_people','houses_checked','containers','adult_catches','case_patient'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);   -- approved logins read; only admins pass the write policies
  end loop;
  foreach t in array array['places','place_names','visits','visit_people','houses_checked','containers','adult_catches'] loop
    execute format('drop policy if exists "%s: approved read" on public.%I', t, t);
    execute format('drop policy if exists "%s: admin write" on public.%I', t, t);
    execute format('create policy "%s: approved read" on public.%I for select to authenticated using (public.is_approved())', t, t);
    execute format('create policy "%s: admin write" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
  end loop;
  foreach t in array array['place_names_id_seq','houses_checked_id_seq','containers_id_seq','adult_catches_id_seq'] loop
    execute format('revoke all on sequence public.%I from public, anon, authenticated', t);
    execute format('grant usage, select on sequence public.%I to authenticated', t);
  end loop;
end $$;
revoke all on public.est_unplaced_visits from public, anon, authenticated;
grant select on public.est_unplaced_visits to authenticated;      -- follows row security: approved logins only

-- functions: anon can call nothing; logins can call only the two the console uses, and both refuse non-admins
do $$ declare f text; begin
  foreach f in array array['est_norm(text)', 'est_grid_cell(double precision, double precision, double precision)', 'est_dist_m(double precision, double precision, double precision, double precision)',
      'est_num(jsonb, text)', 'est_arr(jsonb, text)', 'est_date(text)', 'est_api_admin()', 'est_refresh_places()', 'est_place_for(text, text, double precision, double precision)',
      'est_file_survey(text, bigint, text, text, timestamptz, jsonb)', 'est_file_one()', 'est_file_all()', 'est_link_visits()', 'est_lock_patient()', 'est_lock_patient_after()',
      'est_totals()', 'est_check_totals()', 'est_refile_all()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function public.est_check_totals() to authenticated;
grant execute on function public.est_refile_all() to authenticated;

-- ── 7. copy the past across now ──────────────────────────────────────────
select * from public.est_file_all();
select * from public.est_totals();
