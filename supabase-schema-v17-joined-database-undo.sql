-- EST v2.0 · undo for schema v17 (joined database, patient details locked)
-- Puts patient name and phone back on the cases rows, removes the filing triggers, the visit tables,
-- the visit_id links and the helpers. The four survey tables were never touched and are not touched here.

-- patient details back to the open columns
drop trigger if exists aaa_est_lock_patient on public.cases;
drop trigger if exists aaa_est_lock_patient_after on public.cases;
update public.cases c set patient_name = coalesce(c.patient_name, p.patient_name), phone = coalesce(c.phone, p.phone)
  from public.case_patient p where p.case_id = c.id;
drop table if exists public.case_patient;
drop function if exists public.est_lock_patient();
drop function if exists public.est_lock_patient_after();

-- filing triggers off the survey tables
do $$ declare t text; begin
  foreach t in array array['larval_surveys','adult_surveys','manual_larval_surveys','manual_adult_surveys'] loop
    if to_regclass('public.' || t) is not null then execute format('drop trigger if exists zz_est_file_survey on public.%I', t); end if;
  end loop;
end $$;

-- links off the existing tables
do $$ declare t text; begin
  foreach t in array array['ovitrap_readings','lighttrap_readings','interventions','response_tasks','followups','house_rechecks'] loop
    if to_regclass('public.' || t) is not null then execute format('alter table public.%I drop column if exists visit_id', t); end if;
  end loop;
end $$;

drop view if exists public.est_unplaced_visits;
drop function if exists public.est_refile_all();
drop function if exists public.est_check_totals();
drop function if exists public.est_totals();
drop function if exists public.est_link_visits();
drop function if exists public.est_file_all();
drop function if exists public.est_file_one();
drop function if exists public.est_file_survey(text, bigint, text, text, timestamptz, jsonb);
drop function if exists public.est_place_for(text, text, double precision, double precision);
drop function if exists public.est_refresh_places();

drop table if exists public.adult_catches;
drop table if exists public.containers;
drop table if exists public.houses_checked;
drop table if exists public.visit_people;
drop table if exists public.visits;
drop table if exists public.place_names;
drop table if exists public.places;

drop function if exists public.est_api_admin();
drop function if exists public.est_date(text);
drop function if exists public.est_arr(jsonb, text);
drop function if exists public.est_num(jsonb, text);
drop function if exists public.est_dist_m(double precision, double precision, double precision, double precision);
drop function if exists public.est_norm(text);
-- est_grid_cell is shared with the optional v15 file; it is left in place.
