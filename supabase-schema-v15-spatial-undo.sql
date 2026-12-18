-- EST v2.0 · undo for schema v15 (spatial). Removes the helpers, the generated
-- points and their indexes. lat / lng columns and all data stay untouched.
drop function if exists public.est_near(text, double precision, double precision, double precision);
drop function if exists public.est_grid_cell(double precision, double precision, double precision);
do $$
declare t text;
begin
  foreach t in array array['ovitraps','ovitrap_readings','cases','breeding_sites','site_observations','followups','localities_master','ews_alerts']
  loop
    if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = t) then
      execute format('drop index if exists public.%I', t || '_geom_idx');
      execute format('drop index if exists public.%I', t || '_grid_idx');
      execute format('alter table public.%I drop column if exists grid_cell', t);
      execute format('alter table public.%I drop column if exists geom', t);
    end if;
  end loop;
end $$;
alter table public.ovitraps drop column if exists gps_accuracy;
-- PostGIS itself is left installed (harmless); drop it only if nothing else uses it:
-- drop extension if exists postgis;
