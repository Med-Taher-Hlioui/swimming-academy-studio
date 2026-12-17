-- Phase 7 Attendance radar: per-academy alert thresholds and family follow-ups.
-- Additive only. Rates and alerts are computed from existing sessions/roster/attendance;
-- this migration stores only thresholds, follow-up statuses and their append-only history.

create table private.attendance_alert_settings (
  academy_id uuid primary key references public.academies(id),
  consecutive_absences smallint not null default 2 check (consecutive_absences between 2 and 10),
  minimum_rate smallint not null default 60 check (minimum_rate between 10 and 100),
  row_version bigint not null default 1 check (row_version > 0),
  updated_by_membership_id uuid not null,
  updated_by_name text,
  updated_at timestamptz not null default clock_timestamp()
);

create table private.attendance_followups (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references public.academies(id),
  swimmer_id uuid not null,
  alert_kind text not null check (alert_kind in ('consecutive_absences','low_rate')),
  alert_key text not null,
  status text not null check (status in ('to_contact','contacted','resolved')),
  note text check (note is null or length(note) between 1 and 500),
  row_version bigint not null default 1 check (row_version > 0),
  updated_by_membership_id uuid not null,
  updated_by_name text,
  updated_at timestamptz not null default clock_timestamp(),
  unique (academy_id,id),
  unique (academy_id,swimmer_id,alert_kind,alert_key),
  foreign key (academy_id,swimmer_id) references public.swimmers(academy_id,id),
  check ((alert_kind = 'consecutive_absences' and alert_key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
      or (alert_kind = 'low_rate' and alert_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'))
);

create table private.attendance_followup_events (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null,
  followup_id uuid not null,
  previous_status text check (previous_status in ('to_contact','contacted','resolved')),
  new_status text not null check (new_status in ('to_contact','contacted','resolved')),
  note text,
  actor_membership_id uuid not null,
  actor_name text,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (academy_id,followup_id) references private.attendance_followups(academy_id,id)
);
create index attendance_followup_events_followup on private.attendance_followup_events(academy_id,followup_id,created_at);

create function private.attendance_history_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Follow-up history is append-only' using errcode='42501';
end $$;
create trigger attendance_followup_events_append_only before update or delete on private.attendance_followup_events
for each row execute function private.attendance_history_append_only();

do $$
declare name text;
begin
  foreach name in array array['attendance_alert_settings','attendance_followups','attendance_followup_events']
  loop
    execute format('alter table private.%I enable row level security',name);
    execute format('revoke all on private.%I from public, anon, authenticated, service_role',name);
    execute format('grant select on private.%I to authenticated',name);
    execute format('create policy radar_admin_read on private.%I for select to authenticated using (private.has_role(academy_id,''admin''))',name);
  end loop;
end $$;

create function private.radar_actor_name(p_membership uuid) returns text
language sql stable security definer set search_path = '' as $$
  select p.display_name from public.academy_memberships m join public.profiles p on p.id = m.profile_id where m.id = p_membership
$$;
revoke all on function private.radar_actor_name(uuid) from public,anon,authenticated,service_role;

-- Admin: thresholds. p_expected null creates the academy row; otherwise optimistic update.
create function private.academy_save_attendance_alert_settings(p_academy uuid,p_expected bigint,p_consecutive integer,p_minimum_rate integer) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  result bigint;
begin
  actor := private.require_admin(p_academy);
  if p_expected is null then
    insert into private.attendance_alert_settings(academy_id,consecutive_absences,minimum_rate,updated_by_membership_id,updated_by_name)
    values(p_academy,p_consecutive,p_minimum_rate,actor,private.radar_actor_name(actor))
    on conflict (academy_id) do nothing returning row_version into result;
  else
    update private.attendance_alert_settings set consecutive_absences=p_consecutive,minimum_rate=p_minimum_rate,
      updated_by_membership_id=actor,updated_by_name=private.radar_actor_name(actor),updated_at=clock_timestamp(),row_version=row_version+1
    where academy_id=p_academy and row_version=p_expected returning row_version into result;
  end if;
  if result is null then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
  return result;
end $$;
create function public.academy_save_attendance_alert_settings(p_academy uuid,p_expected bigint,p_consecutive integer,p_minimum_rate integer) returns bigint
language sql security invoker set search_path = '' as $$
  select private.academy_save_attendance_alert_settings(p_academy,p_expected,p_consecutive,p_minimum_rate)
$$;
revoke all on function private.academy_save_attendance_alert_settings(uuid,bigint,integer,integer),public.academy_save_attendance_alert_settings(uuid,bigint,integer,integer) from public,anon,authenticated,service_role;
grant execute on function private.academy_save_attendance_alert_settings(uuid,bigint,integer,integer),public.academy_save_attendance_alert_settings(uuid,bigint,integer,integer) to authenticated;

-- Admin: create or change a family follow-up; every change appends one history event.
create function private.academy_set_attendance_followup(p_academy uuid,p_swimmer uuid,p_kind text,p_key text,p_expected bigint,p_status text,p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  actor_label text;
  existing private.attendance_followups;
  result uuid;
  clean_note text := nullif(btrim(p_note),'');
begin
  actor := private.require_admin(p_academy);
  actor_label := private.radar_actor_name(actor);
  if p_expected is null then
    insert into private.attendance_followups(academy_id,swimmer_id,alert_kind,alert_key,status,note,updated_by_membership_id,updated_by_name)
    values(p_academy,p_swimmer,p_kind,p_key,p_status,clean_note,actor,actor_label) returning id into result;
    insert into private.attendance_followup_events(academy_id,followup_id,previous_status,new_status,note,actor_membership_id,actor_name)
    values(p_academy,result,null,p_status,clean_note,actor,actor_label);
  else
    select * into existing from private.attendance_followups
    where academy_id=p_academy and swimmer_id=p_swimmer and alert_kind=p_kind and alert_key=p_key and row_version=p_expected
    for update;
    if not found then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
    update private.attendance_followups set status=p_status,note=clean_note,updated_by_membership_id=actor,updated_by_name=actor_label,
      updated_at=clock_timestamp(),row_version=row_version+1
    where academy_id=p_academy and id=existing.id returning id into result;
    insert into private.attendance_followup_events(academy_id,followup_id,previous_status,new_status,note,actor_membership_id,actor_name)
    values(p_academy,result,existing.status,p_status,clean_note,actor,actor_label);
  end if;
  return result;
end $$;
create function public.academy_set_attendance_followup(p_academy uuid,p_swimmer uuid,p_kind text,p_key text,p_expected bigint,p_status text,p_note text) returns uuid
language sql security invoker set search_path = '' as $$
  select private.academy_set_attendance_followup(p_academy,p_swimmer,p_kind,p_key,p_expected,p_status,p_note)
$$;
revoke all on function private.academy_set_attendance_followup(uuid,uuid,text,text,bigint,text,text),public.academy_set_attendance_followup(uuid,uuid,text,text,bigint,text,text) from public,anon,authenticated,service_role;
grant execute on function private.academy_set_attendance_followup(uuid,uuid,text,text,bigint,text,text),public.academy_set_attendance_followup(uuid,uuid,text,text,bigint,text,text) to authenticated;

-- Admin read views (RLS of the private tables applies through security_invoker).
create view public.academy_admin_attendance_alert_settings with (security_invoker=true) as
  select academy_id,consecutive_absences,minimum_rate,row_version,updated_by_name,updated_at from private.attendance_alert_settings;
create view public.academy_admin_attendance_followups with (security_invoker=true) as
  select id,academy_id,swimmer_id,alert_kind,alert_key,status,note,row_version,updated_by_name,updated_at from private.attendance_followups;
create view public.academy_admin_attendance_followup_events with (security_invoker=true) as
  select id,academy_id,followup_id,previous_status,new_status,note,actor_name,created_at from private.attendance_followup_events;
revoke all on public.academy_admin_attendance_alert_settings,public.academy_admin_attendance_followups,public.academy_admin_attendance_followup_events
  from public,anon,authenticated,service_role;
grant select on public.academy_admin_attendance_alert_settings,public.academy_admin_attendance_followups,public.academy_admin_attendance_followup_events
  to authenticated;
