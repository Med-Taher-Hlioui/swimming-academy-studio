-- Phase 6.8 Admin Documents: optional expiry date on registration document statuses.
-- Additive only: one nullable column, one Admin write RPC, the Admin view extended at the end,
-- and a new Parent read RPC. Existing functions and data are unchanged.

alter table private.registration_document_statuses add column valid_until date;
comment on column private.registration_document_statuses.valid_until is
  'Last valid day (academy local date) for expiring documents. NULL means no expiry recorded.';

-- Admin: set or clear the expiry date. Only expiring document types accept a date.
-- Like status changes, any change unpublishes the record until the Admin publishes it again.
create function private.academy_save_document_expiry(p_academy uuid,p_swimmer uuid,p_type text,p_expected bigint,p_valid_until date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  result uuid;
begin
  perform private.require_admin(p_academy);
  if p_type is null or p_type not in ('certificate','insurance') then
    raise exception 'Document type has no expiry date' using errcode='23514';
  end if;
  update private.registration_document_statuses set valid_until=p_valid_until,parent_visible=false
  where academy_id=p_academy and swimmer_id=p_swimmer and document_type=p_type and row_version=p_expected
  returning id into result;
  if result is null then raise exception 'Record unavailable, invalid or stale' using errcode='40001'; end if;
  return result;
end $$;
create function public.academy_save_document_expiry(p_academy uuid,p_swimmer uuid,p_type text,p_expected bigint,p_valid_until date) returns uuid
language sql security invoker set search_path = '' as $$
  select private.academy_save_document_expiry(p_academy,p_swimmer,p_type,p_expected,p_valid_until)
$$;
revoke all on function private.academy_save_document_expiry(uuid,uuid,text,bigint,date),public.academy_save_document_expiry(uuid,uuid,text,bigint,date) from public,anon,authenticated,service_role;
grant execute on function private.academy_save_document_expiry(uuid,uuid,text,bigint,date),public.academy_save_document_expiry(uuid,uuid,text,bigint,date) to authenticated;

-- Admin view: same columns in the same order, valid_until appended.
create or replace view public.academy_admin_registration_document_statuses with (security_invoker=true) as
  select id,academy_id,swimmer_id,document_type,source_batch_id,source_code,status,parent_visible,row_version,valid_until
  from private.registration_document_statuses;
revoke all on public.academy_admin_registration_document_statuses from public,anon,authenticated,service_role;
grant select on public.academy_admin_registration_document_statuses to authenticated;

-- Parent: published statuses of a verified child, with the expiry date.
-- Same filters as academy_parent_documents, which stays available unchanged.
create function private.academy_parent_document_statuses(p_academy uuid,p_swimmer uuid) returns table(document_type text,status text,valid_until date)
language sql stable security definer set search_path = '' as $$
  select d.document_type,d.status,d.valid_until from private.registration_document_statuses d
  where d.academy_id=p_academy and d.swimmer_id=p_swimmer and d.parent_visible
    and private.parent_history_from(p_academy,p_swimmer) is not null
$$;
create function public.academy_parent_document_statuses(p_academy uuid,p_swimmer uuid) returns table(document_type text,status text,valid_until date)
language sql stable security invoker set search_path = '' as $$
  select * from private.academy_parent_document_statuses(p_academy,p_swimmer)
$$;
revoke all on function private.academy_parent_document_statuses(uuid,uuid),public.academy_parent_document_statuses(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.academy_parent_document_statuses(uuid,uuid),public.academy_parent_document_statuses(uuid,uuid) to authenticated;
