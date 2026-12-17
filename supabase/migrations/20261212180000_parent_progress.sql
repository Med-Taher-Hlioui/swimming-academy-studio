-- Phase 10 Parent progress and notifications. Additive: per-parent read marks for the in-app feed,
-- and a parent-safe read of the academy's absence alert thresholds. No sending of any kind.

create table public.parent_notification_reads (
  academy_id uuid not null references public.academies(id),
  parent_membership_id uuid not null,
  item_key text not null check (item_key ~ '^(note|absence|document):[A-Za-z0-9:_-]{1,200}$'),
  read_at timestamptz not null default clock_timestamp(),
  primary key (academy_id,parent_membership_id,item_key),
  foreign key (academy_id,parent_membership_id) references public.academy_memberships(academy_id,id)
);
alter table public.parent_notification_reads enable row level security;
revoke all on public.parent_notification_reads from public,anon,authenticated,service_role;
grant select on public.parent_notification_reads to authenticated;
create policy own_reads on public.parent_notification_reads for select to authenticated
using (exists(select 1 from public.academy_memberships m
  where m.academy_id = parent_notification_reads.academy_id and m.id = parent_notification_reads.parent_membership_id
    and m.profile_id = private.current_user_id() and m.role = 'parent' and m.status = 'active'));

-- Active parent membership of the caller with at least one verified, unrevoked child; null otherwise.
create function private.verified_parent_membership(p_academy uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.academy_memberships m
  join public.academies a on a.id = m.academy_id and a.status = 'active'
  where m.academy_id = p_academy and m.profile_id = private.current_user_id() and m.role = 'parent' and m.status = 'active'
    and exists(select 1 from public.guardian_swimmers g where g.academy_id = m.academy_id and g.parent_membership_id = m.id
      and g.revoked_at is null and g.verified_at is not null)
  limit 1
$$;
revoke all on function private.verified_parent_membership(uuid) from public,anon,authenticated,service_role;
grant execute on function private.verified_parent_membership(uuid) to authenticated;

create function private.academy_mark_notifications_read(p_academy uuid,p_keys text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare parent uuid; added integer;
begin
  parent := private.verified_parent_membership(p_academy);
  if parent is null then raise exception 'Notification operation not permitted' using errcode = '42501'; end if;
  if p_keys is null or cardinality(p_keys) = 0 or cardinality(p_keys) > 200
    or exists(select 1 from unnest(p_keys) k where k is null or k !~ '^(note|absence|document):[A-Za-z0-9:_-]{1,200}$')
  then raise exception 'Invalid notification keys' using errcode = '23514'; end if;
  insert into public.parent_notification_reads(academy_id,parent_membership_id,item_key)
    select distinct p_academy,parent,k from unnest(p_keys) k
  on conflict do nothing;
  get diagnostics added = row_count;
  return added;
end $$;

-- Only the two thresholds, only for a verified parent. Defaults match the Admin radar defaults.
create function private.academy_parent_alert_settings(p_academy uuid)
returns table(consecutive_absences integer,minimum_rate integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.verified_parent_membership(p_academy) is null then
    raise exception 'Settings not available' using errcode = '42501';
  end if;
  return query select coalesce(s.consecutive_absences,2)::integer,coalesce(s.minimum_rate,60)::integer
    from (select 1) one left join private.attendance_alert_settings s on s.academy_id = p_academy;
end $$;

create function public.academy_mark_notifications_read(p_academy uuid,p_keys text[]) returns integer
language sql security invoker set search_path = '' as $$ select private.academy_mark_notifications_read(p_academy,p_keys) $$;
create function public.academy_parent_alert_settings(p_academy uuid)
returns table(consecutive_absences integer,minimum_rate integer)
language sql stable security invoker set search_path = '' as $$ select * from private.academy_parent_alert_settings(p_academy) $$;

revoke all on function
  private.academy_mark_notifications_read(uuid,text[]), public.academy_mark_notifications_read(uuid,text[]),
  private.academy_parent_alert_settings(uuid), public.academy_parent_alert_settings(uuid)
from public,anon,authenticated,service_role;
grant execute on function
  private.academy_mark_notifications_read(uuid,text[]), public.academy_mark_notifications_read(uuid,text[]),
  private.academy_parent_alert_settings(uuid), public.academy_parent_alert_settings(uuid)
to authenticated;
