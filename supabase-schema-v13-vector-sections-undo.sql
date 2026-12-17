-- EST v2.0 · schema v13 UNDO · removes the master localities, ovitraps, follow-ups and
-- breeding-site register tables and puts the case disease list back to v12. Surveys are not touched.
do $$
declare t text;
begin
  foreach t in array array['localities_master','ovitraps','ovitrap_readings','lighttrap_readings','followups','breeding_sites','site_observations'] loop
    execute format('drop trigger if exists est_audit on public.%I', t);
    execute format('drop trigger if exists stamp_created_by on public.%I', t);
  end loop;
end $$;
drop trigger if exists guard_followup_edit on public.followups;
drop function if exists public.guard_followup_edit();
drop function if exists public.stamp_created_by();
drop table if exists public.site_observations;
drop table if exists public.breeding_sites;
drop table if exists public.followups;
drop table if exists public.ovitrap_readings;
drop table if exists public.lighttrap_readings;
drop table if exists public.ovitraps;
drop table if exists public.localities_master;
drop table if exists public.ews_alerts;
alter table public.cases drop constraint if exists cases_disease_check;
alter table public.cases add constraint cases_disease_check check (disease in ('dengue','malaria','chikungunya','other'));
select 'v13 vector sections removed' as result;
