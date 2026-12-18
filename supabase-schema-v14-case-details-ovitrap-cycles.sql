-- ═══════════════════════════════════════════════════════════════════════
-- EST v2.0 · schema v14 · CASE DETAILS + ACTION TAKEN, OVITRAP CYCLES
-- ═══════════════════════════════════════════════════════════════════════
-- cases            patient name and phone (the owner's decision of 18 Dec; the
--                  earlier rule of no identity is reversed), and the action taken
--                  after the response survey (recorded on the phone)
--                  A field login assigned to the case may now set: patient_name,
--                  phone, address, the map point, and the action taken.
-- ovitrap_readings one row per trap per cycle, in stages: set (deployed, with
--                  a collection due date) → recovered / lost / damaged / dry →
--                  read (egg count after the microscope). Ovitrap index =
--                  positive / recovered; egg density = mean eggs per positive trap.
--                  Field logins may update the rows they set or are assigned.
-- The collection delay (default 7 days) is a row in thresholds, idx 'OVITRAP',
-- written from Settings on the dashboard.
-- Run after v13b. Safe to re-run. Undo: supabase-schema-v14-case-details-ovitrap-cycles-undo.sql
-- ═══════════════════════════════════════════════════════════════════════

-- ── cases ──────────────────────────────────────────────────────────────
alter table public.cases add column if not exists patient_name text;
alter table public.cases add column if not exists phone        text;
alter table public.cases add column if not exists action_taken text;      -- comma-separated codes: source_reduction, larvicide, fogging, health_education, referred, none_needed
alter table public.cases add column if not exists action_notes text;
alter table public.cases add column if not exists action_at    timestamptz;
alter table public.cases add column if not exists action_by    text;

create or replace function public.guard_case_response_edit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then
    if tg_table_name = 'cases' then new.updated_at := now(); end if;
    return new;
  end if;
  if tg_table_name = 'cases' then
    if new.case_ref is distinct from old.case_ref or new.disease is distinct from old.disease or new.case_date is distinct from old.case_date
       or new.district is distinct from old.district or new.locality is distinct from old.locality or new.source is distinct from old.source
       or new.radius_m is distinct from old.radius_m or new.notes is distinct from old.notes
       or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
      raise exception 'field logins may only set the patient details, the case point and the action taken';
    end if;
    if new.point_source not in ('house','map','locality','none') then raise exception 'bad point source'; end if;
    if new.action_taken is distinct from old.action_taken then new.action_by := coalesce(public.my_username(), new.action_by); new.action_at := coalesce(new.action_at, now()); end if;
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

-- ── traps: plain codes OT-01, OT-02… that restart at 01 each day, so a trap is
--    identified by code + station (the login that registered it) + deployment date ──
alter table public.ovitraps drop constraint if exists ovitraps_trap_code_key;
alter table public.ovitraps drop constraint if exists ovitraps_code_station_key;
alter table public.ovitraps add column if not exists state       text;
alter table public.ovitraps add column if not exists zone        text;
alter table public.ovitraps add column if not exists deployed_on date;
update public.ovitraps set deployed_on = coalesce(created_at::date, current_date) where deployed_on is null;
alter table public.ovitraps alter column deployed_on set default current_date;
alter table public.ovitraps alter column deployed_on set not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ovitraps_code_station_day_key') then
    alter table public.ovitraps add constraint ovitraps_code_station_day_key unique (trap_code, created_by, deployed_on);
  end if;
end $$;

-- ── ovitrap cycles ──────────────────────────────────────────────────────
alter table public.ovitrap_readings add column if not exists state        text;
alter table public.ovitrap_readings add column if not exists zone         text;
alter table public.ovitrap_readings add column if not exists workers      text;
alter table public.ovitrap_readings add column if not exists officers     text;
alter table public.ovitrap_readings add column if not exists gps_accuracy double precision;
alter table public.ovitrap_readings add column if not exists set_date     date;
alter table public.ovitrap_readings add column if not exists set_at       timestamptz;
alter table public.ovitrap_readings add column if not exists collect_due  timestamptz;
alter table public.ovitrap_readings add column if not exists collected_at timestamptz;
alter table public.ovitrap_readings add column if not exists status       text not null default 'read';
alter table public.ovitrap_readings add column if not exists lab_at       timestamptz;
alter table public.ovitrap_readings add column if not exists assigned_to  text;
alter table public.ovitrap_readings add column if not exists lat          double precision;
alter table public.ovitrap_readings add column if not exists lng          double precision;
alter table public.ovitrap_readings drop constraint if exists ovitrap_readings_status_check;
alter table public.ovitrap_readings add constraint ovitrap_readings_status_check check (status in ('set','recovered','lost','damaged','dry','read'));
alter table public.ovitrap_readings alter column status set default 'set';
create index if not exists ovitrap_readings_assigned_idx on public.ovitrap_readings (upper(assigned_to), status);

-- a field login may update the cycles it set or is assigned to (stage changes and the egg count)
drop policy if exists "ovitrap_readings: field update own" on public.ovitrap_readings;
create policy "ovitrap_readings: field update own" on public.ovitrap_readings for update to authenticated
  using (public.is_approved() and (upper(coalesce(read_by, '')) = upper(coalesce(public.my_username(), '')) or upper(coalesce(assigned_to, '')) = upper(coalesce(public.my_username(), ''))))
  with check (public.is_approved());

-- a field login may update the traps it registered (re-fixing the GPS pin, correcting the site)
drop policy if exists "ovitraps: field update own" on public.ovitraps;
create policy "ovitraps: field update own" on public.ovitraps for update to authenticated
  using (public.is_approved() and upper(coalesce(created_by, '')) = upper(coalesce(public.my_username(), '')))
  with check (public.is_approved());

select 'v14 case details and ovitrap cycles applied' as result;
