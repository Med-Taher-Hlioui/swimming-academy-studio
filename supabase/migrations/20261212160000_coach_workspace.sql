-- Phase 9 Coach workspace. Additive: coach session open/close, coach note publication,
-- coach invitations linked to a coach card. Admin functions are unchanged.

-- ------------------------------------------------------------------ note publication by its coach author
-- The publisher was limited to Admin memberships by a foreign key on the generated admin_role column.
-- Replace it with a plain academy membership key; the trigger below decides who may publish.
do $$
declare constraint_name text;
begin
  select c.conname into constraint_name from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
  where c.conrelid = 'public.swimmer_notes'::regclass and c.contype = 'f' and a.attname = 'published_by_membership_id';
  if constraint_name is null then raise exception 'Note publisher key not found'; end if;
  execute format('alter table public.swimmer_notes drop constraint %I',constraint_name);
end $$;
alter table public.swimmer_notes add constraint swimmer_notes_publisher_membership_fkey
  foreign key (academy_id,published_by_membership_id) references public.academy_memberships(academy_id,id);

-- Same rules as before, plus: a coach may publish a note they wrote, for a swimmer currently theirs.
create or replace function private.guard_note() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.body is distinct from old.body then
    new.visibility := 'internal';
    new.published_at := null;
    new.published_by_membership_id := null;
  end if;
  if new.visibility = 'parent_visible' and (tg_op = 'INSERT' or old.visibility <> 'parent_visible') then
    if not (private.has_role(new.academy_id,'admin') or (
      new.published_by_membership_id = new.author_membership_id
      and exists(select 1 from public.academy_memberships m
        where m.academy_id = new.academy_id and m.id = new.author_membership_id and m.role = 'coach'
          and m.status = 'active' and m.profile_id = private.current_user_id())
      and private.coach_swimmer(new.academy_id,new.swimmer_id)))
    then
      raise exception 'Only an administrator or the authoring coach can publish notes' using errcode = '42501';
    end if;
  end if;
  if not exists(select 1 from public.academy_memberships m
    where m.academy_id = new.academy_id and m.id = new.author_membership_id and m.role in ('admin','coach'))
  then raise exception 'Invalid note author' using errcode = '23514'; end if;
  return new;
end $$;
revoke all on function private.guard_note() from public,anon,authenticated,service_role;

create function private.academy_coach_publish_note(p_academy uuid,p_note uuid,p_expected bigint) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare note public.swimmer_notes; coach_membership uuid;
begin
  perform private.lock_academy(p_academy);
  select m.id into coach_membership from public.academy_memberships m
    where m.academy_id = p_academy and m.profile_id = private.current_user_id() and m.role = 'coach' and m.status = 'active';
  select * into note from public.swimmer_notes where academy_id = p_academy and id = p_note for update;
  if coach_membership is null or not found or note.deleted_at is not null or note.author_membership_id <> coach_membership
    or not private.coach_swimmer(p_academy,note.swimmer_id) then
    raise exception 'Note operation not permitted' using errcode = '42501';
  end if;
  if note.row_version <> p_expected then raise exception 'Note unavailable or stale version' using errcode = '40001'; end if;
  if note.visibility = 'parent_visible' then return note.id; end if;
  update public.swimmer_notes set visibility = 'parent_visible',published_at = clock_timestamp(),published_by_membership_id = coach_membership
    where academy_id = p_academy and id = p_note;
  return note.id;
end $$;

-- ------------------------------------------------------------------ coach opens and closes today's own session
create function private.academy_coach_session_status(p_academy uuid,p_session uuid,p_status text,p_expected bigint) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare occurrence public.sessions;
begin
  perform private.lock_academy(p_academy);
  select * into occurrence from public.sessions where academy_id = p_academy and id = p_session for update;
  if not found or not private.coach_session(p_academy,p_session) then
    raise exception 'Session operation not permitted' using errcode = '42501';
  end if;
  if occurrence.row_version <> p_expected then raise exception 'Stale session version' using errcode = '40001'; end if;
  if occurrence.session_date <> private.academy_today(p_academy)
    or not ((p_status = 'open' and occurrence.status = 'scheduled') or (p_status = 'closed' and occurrence.status = 'open'))
  then raise exception 'Invalid session transition' using errcode = '23514'; end if;
  update public.sessions set status = p_status,
    opened_at = case when p_status = 'open' then clock_timestamp() else opened_at end,
    closed_at = case when p_status = 'closed' then clock_timestamp() else closed_at end
    where academy_id = p_academy and id = p_session;
  return p_session;
end $$;

-- ------------------------------------------------------------------ coach invitations tied to a coach card
alter table public.academy_invitations add column coach_id uuid;
alter table public.academy_invitations add constraint academy_invitations_coach_fkey
  foreign key (academy_id,coach_id) references public.coaches(academy_id,id);
alter table public.academy_invitations add constraint academy_invitations_coach_role_check
  check (coach_id is null or invited_role = 'coach');

create function private.academy_issue_coach_invitation(p_academy uuid,p_coach uuid,p_email text)
returns table(invitation_id uuid,token text,expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare actor uuid; recipient text; issued_token text;
begin
  actor := private.require_admin(p_academy);
  recipient := lower(btrim(p_email));
  if recipient is null or recipient !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Valid recipient required' using errcode = '23514';
  end if;
  if not exists(select 1 from public.coaches where academy_id = p_academy and id = p_coach and archived_at is null and membership_id is null) then
    raise exception 'Coach card unavailable or already linked' using errcode = '23514';
  end if;
  update public.academy_invitations set status = 'revoked',revoked_at = clock_timestamp()
    where academy_id = p_academy and invited_role = 'coach' and status = 'pending'
      and (coach_id = p_coach or recipient_email_normalized = recipient);
  issued_token := rtrim(translate(encode(extensions.gen_random_bytes(32),'base64'),'+/','-_'),'=');
  return query
    insert into public.academy_invitations(academy_id,recipient_email_normalized,invited_role,invited_by_membership_id,token_hash,coach_id)
    values(p_academy,recipient,'coach',actor,extensions.digest(issued_token,'sha256'),p_coach)
    returning id,issued_token,academy_invitations.expires_at;
end $$;

-- Coach-only accept: refuses other roles, accepts through the existing operation, then links the card.
-- Any failure rolls back the acceptance too.
create function private.accept_coach_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare tenant uuid; card uuid; membership uuid;
begin
  if private.current_user_id() is null or p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  select i.academy_id into tenant from public.academy_invitations i
    where i.token_hash = extensions.digest(p_token,'sha256') and i.invited_role = 'coach';
  if tenant is null then raise exception 'Invitation unavailable' using errcode = '42501'; end if;
  perform private.lock_academy(tenant);
  select i.coach_id into card from public.academy_invitations i
    where i.academy_id = tenant and i.token_hash = extensions.digest(p_token,'sha256') and i.invited_role = 'coach';
  membership := public.academy_accept_invitation(p_token);
  if card is not null then
    update public.coaches set membership_id = membership
      where academy_id = tenant and id = card and archived_at is null and (membership_id is null or membership_id = membership);
    if not found then raise exception 'Coach card unavailable; administrator review required' using errcode = '23514'; end if;
  end if;
  return tenant;
end $$;

-- ------------------------------------------------------------------ public wrappers and grants
create function public.academy_coach_publish_note(p_academy uuid,p_note uuid,p_expected bigint) returns uuid
language sql security invoker set search_path = '' as $$ select private.academy_coach_publish_note(p_academy,p_note,p_expected) $$;
create function public.academy_coach_session_status(p_academy uuid,p_session uuid,p_status text,p_expected bigint) returns uuid
language sql security invoker set search_path = '' as $$ select private.academy_coach_session_status(p_academy,p_session,p_status,p_expected) $$;
create function public.academy_issue_coach_invitation(p_academy uuid,p_coach uuid,p_email text)
returns table(invitation_id uuid,token text,expires_at timestamptz)
language sql security invoker set search_path = '' as $$ select * from private.academy_issue_coach_invitation(p_academy,p_coach,p_email) $$;
create function public.academy_accept_coach_invitation(p_token text) returns uuid
language sql security invoker set search_path = '' as $$ select private.accept_coach_invitation(p_token) $$;

revoke all on function
  private.academy_coach_publish_note(uuid,uuid,bigint), public.academy_coach_publish_note(uuid,uuid,bigint),
  private.academy_coach_session_status(uuid,uuid,text,bigint), public.academy_coach_session_status(uuid,uuid,text,bigint),
  private.academy_issue_coach_invitation(uuid,uuid,text), public.academy_issue_coach_invitation(uuid,uuid,text),
  private.accept_coach_invitation(text), public.academy_accept_coach_invitation(text)
from public,anon,authenticated,service_role;
grant execute on function
  private.academy_coach_publish_note(uuid,uuid,bigint), public.academy_coach_publish_note(uuid,uuid,bigint),
  private.academy_coach_session_status(uuid,uuid,text,bigint), public.academy_coach_session_status(uuid,uuid,text,bigint),
  private.academy_issue_coach_invitation(uuid,uuid,text), public.academy_issue_coach_invitation(uuid,uuid,text),
  private.accept_coach_invitation(text), public.academy_accept_coach_invitation(text)
to authenticated;
