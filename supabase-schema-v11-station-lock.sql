-- ═══════════════════════════════════════════════════════════════════════════
-- EST v2.0 · schema v11 · STATION LOCK
-- ═══════════════════════════════════════════════════════════════════════════
-- A survey always carries the station of the login that saved it. The phone
-- sends the username text with every upload; from now the database replaces
-- it with the signed-in profile's username (exact spelling) for everyone but
-- admins, and also sets the "savedBy" name inside the survey record. A worker
-- can no longer file a survey under another station's name, and the same
-- station typed in different letter case no longer splits its data.
--
-- Admins (dashboard) may still upload or edit on behalf of any station.
-- Run after v10. Safe to re-run. Undo: supabase-schema-v11-station-lock-undo.sql
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.stamp_survey_owner()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_user text;
begin
  if auth.uid() is not null then
    if new.user_id is null then new.user_id := auth.uid(); end if;
    v_user := coalesce(public.my_username(), '');
    if not public.is_admin() then
      -- a non-admin may not file a survey under someone else's id or name
      if new.user_id <> auth.uid() then new.user_id := auth.uid(); end if;
      if v_user <> '' then
        new.username := v_user;
        if new.data is not null and jsonb_typeof(new.data) = 'object' then
          new.data := jsonb_set(new.data, '{savedBy}', to_jsonb(v_user), true);
        end if;
      end if;
    elsif coalesce(new.username, '') = '' then
      new.username := v_user;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.stamp_survey_owner() from public, anon, authenticated;

-- the stamp now also runs on update, so an edit cannot move a survey to another station
do $$
declare t text;
begin
  foreach t in array array['adult_surveys','larval_surveys','manual_adult_surveys','manual_larval_surveys'] loop
    execute format('drop trigger if exists stamp_owner on public.%I', t);
    execute format('create trigger stamp_owner before insert or update on public.%I for each row execute procedure public.stamp_survey_owner()', t);
  end loop;
end $$;

-- insert policy: the row's station must be the login's own station (admins excepted)
do $$
declare t text;
begin
  foreach t in array array['adult_surveys','larval_surveys','manual_adult_surveys','manual_larval_surveys'] loop
    execute format('drop policy if exists "%s: approved add" on public.%I', t, t);
    execute format('create policy "%s: approved add" on public.%I for insert to authenticated
                      with check (public.is_approved() and (public.is_admin() or coalesce(username, '''') = '''' or upper(username) = upper(coalesce(public.my_username(), ''''))))', t, t);
  end loop;
end $$;

select 'v11 station lock applied' as result;
