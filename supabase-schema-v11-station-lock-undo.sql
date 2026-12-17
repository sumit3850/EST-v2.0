-- UNDO for schema v11: back to the v10 owner stamp (insert only, username kept as sent)
create or replace function public.stamp_survey_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    if new.user_id is null then new.user_id := auth.uid(); end if;
    if coalesce(new.username, '') = '' then new.username := coalesce(public.my_username(), ''); end if;
    if not public.is_admin() and new.user_id <> auth.uid() then new.user_id := auth.uid(); end if;
  end if;
  return new;
end;
$$;
do $$
declare t text;
begin
  foreach t in array array['adult_surveys','larval_surveys','manual_adult_surveys','manual_larval_surveys'] loop
    execute format('drop trigger if exists stamp_owner on public.%I', t);
    execute format('create trigger stamp_owner before insert on public.%I for each row execute procedure public.stamp_survey_owner()', t);
    execute format('drop policy if exists "%s: approved add" on public.%I', t, t);
    execute format('create policy "%s: approved add" on public.%I for insert to authenticated with check (public.is_approved())', t, t);
  end loop;
end $$;
select 'v11 undone' as result;
