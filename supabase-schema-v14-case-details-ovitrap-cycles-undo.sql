-- EST v2.0 · schema v14 UNDO · removes the patient details and action columns from cases and the
-- ovitrap cycle columns; puts the v12 case guard back. Surveys are not touched.
drop policy if exists "ovitrap_readings: field update own" on public.ovitrap_readings;
drop policy if exists "ovitraps: field update own" on public.ovitraps;
alter table public.ovitraps drop constraint if exists ovitraps_code_station_day_key;
alter table public.ovitraps drop constraint if exists ovitraps_code_station_key;
alter table public.ovitraps add constraint ovitraps_trap_code_key unique (trap_code);
alter table public.ovitraps drop column if exists state, drop column if exists zone, drop column if exists deployed_on;
alter table public.ovitrap_readings drop column if exists state, drop column if exists zone, drop column if exists workers, drop column if exists officers, drop column if exists gps_accuracy, drop column if exists set_date;
alter table public.ovitrap_readings drop constraint if exists ovitrap_readings_status_check;
alter table public.ovitrap_readings drop column if exists set_at, drop column if exists collect_due, drop column if exists collected_at,
  drop column if exists status, drop column if exists lab_at, drop column if exists assigned_to, drop column if exists lat, drop column if exists lng;
alter table public.cases drop column if exists patient_name, drop column if exists phone, drop column if exists action_taken,
  drop column if exists action_notes, drop column if exists action_at, drop column if exists action_by;
create or replace function public.guard_case_response_edit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then
    if tg_table_name = 'cases' then new.updated_at := now(); end if;
    return new;
  end if;
  if tg_table_name = 'cases' then
    if new.case_ref is distinct from old.case_ref or new.disease is distinct from old.disease or new.case_date is distinct from old.case_date
       or new.district is distinct from old.district or new.locality is distinct from old.locality or new.address is distinct from old.address
       or new.source is distinct from old.source or new.radius_m is distinct from old.radius_m or new.notes is distinct from old.notes
       or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
      raise exception 'field logins may only set the case point';
    end if;
    if new.point_source not in ('house','map') then raise exception 'field logins set the point from a house'; end if;
    new.updated_at := now();
  else
    if new.case_id is distinct from old.case_id or new.task is distinct from old.task or new.assigned_to is distinct from old.assigned_to
       or new.district is distinct from old.district or new.locality is distinct from old.locality or new.due_at is distinct from old.due_at
       or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
      raise exception 'field logins may only close the task';
    end if;
    if new.status = 'cancelled' then raise exception 'only an admin may cancel a task'; end if;
    if new.status = 'done' then
      new.done_by := coalesce(public.my_username(), new.done_by);
      new.done_at := coalesce(new.done_at, now());
    end if;
  end if;
  return new;
end $$;
select 'v14 removed' as result;
