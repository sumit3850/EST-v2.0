-- EST v2.0 · schema v15 · spatial logging (optional, run after v14)
-- Run in Supabase → SQL editor. Undo: supabase-schema-v15-spatial-undo.sql
--
-- What it does: turns the lat / lng pairs the phones already record into real
-- geographic points (PostGIS), indexes them, and adds two helpers the console
-- and the app can call:
--   est_near(table, lat, lng, metres)  → rows of ovitraps / readings / cases / sites within a radius
--   est_grid_cell(lat, lng, metres)    → the id of the grid square a point falls in (default 200 m)
-- and tags every row with its 200 m grid square (grid_cell, generated, indexed) — the phones
-- compute the same id locally, so app and database agree.
-- Nothing existing changes: lat / lng stay as they are, the geom columns are
-- generated from them automatically and are read-only.

create extension if not exists postgis;

-- the grid square a point falls in (same 200 m squares as the early-warning grid on the console)
create or replace function public.est_grid_cell(p_lat double precision, p_lng double precision, p_metres double precision default 200)
returns text language sql immutable as $$
  select case when p_lat is null or p_lng is null then null
         else floor(p_lat * 111320 / p_metres)::text || ':' || floor(p_lng * 111320 * cos(radians(p_lat)) / p_metres)::text end
$$;


-- generated points (null when lat / lng are missing) + spatial indexes
do $$
declare t text;
begin
  foreach t in array array['ovitraps','ovitrap_readings','cases','breeding_sites','site_observations','followups','localities_master','ews_alerts']
  loop
    if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = t) then
      execute format('alter table public.%I add column if not exists geom geography(Point,4326) generated always as (case when lat is not null and lng is not null then ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography end) stored', t);
      execute format('create index if not exists %I on public.%I using gist (geom)', t || '_geom_idx', t);
      execute format('alter table public.%I add column if not exists grid_cell text generated always as (public.est_grid_cell(lat, lng)) stored', t);
      execute format('create index if not exists %I on public.%I (grid_cell)', t || '_grid_idx', t);
    end if;
  end loop;
end $$;

-- GPS quality on the registry rows too (the readings already carry gps_accuracy)
alter table public.ovitraps add column if not exists gps_accuracy double precision;

-- rows of one table within a radius of a point, nearest first
create or replace function public.est_near(p_table text, p_lat double precision, p_lng double precision, p_metres double precision default 200)
returns setof jsonb language plpgsql stable security invoker as $$
begin
  if p_table not in ('ovitraps','ovitrap_readings','cases','breeding_sites','site_observations','followups','localities_master','ews_alerts') then
    raise exception 'est_near: table % is not spatial', p_table;
  end if;
  return query execute format(
    'select to_jsonb(t) || jsonb_build_object(''distance_m'', round(ST_Distance(t.geom, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography)::numeric, 1))
       from public.%I t
      where t.geom is not null and ST_DWithin(t.geom, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $3)
      order by t.geom <-> ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography', p_table)
  using p_lat, p_lng, p_metres;
end $$;

grant execute on function public.est_near(text, double precision, double precision, double precision) to authenticated;
grant execute on function public.est_grid_cell(double precision, double precision, double precision) to authenticated;
