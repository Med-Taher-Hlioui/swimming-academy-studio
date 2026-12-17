-- Phase 5.5 candidate. Apply remotely only under separate explicit approval.
begin;

-- Required by invoker wrappers for the existing trusted server-role entry points.
grant usage on schema private to service_role;

-- Fail atomically if an audited implementation has drifted.
do $preflight$
declare routine record; actual_hash text; actual_api_hash text;
begin
  if has_schema_privilege('authenticated','public','CREATE') or has_schema_privilege('authenticated','private','CREATE')
    or has_schema_privilege('anon','public','CREATE') or has_schema_privilege('anon','private','CREATE')
  then raise exception 'Untrusted schema creation privilege requires review' using errcode='23514'; end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE'))<>24
  then raise exception 'Audited public RPC set changed' using errcode='23514'; end if;
  for routine in select * from (values
    ('public.academy_accept_invitation(text)','9ace0acd9d3535c8b0f0130256396f06','0e7abf8aa1768bccdc86547de9711bae'),
    ('public.academy_amend_roster(uuid, uuid, uuid, boolean, text)','7c7e4cdcc6fa9e0bef24ce75463d1820','11840e02921633ab4f1a35fdebb46190'),
    ('public.academy_assign_coach(uuid, uuid, uuid, date, date, boolean)','e0e5141f909cf9ee315abbd5c10a4bf1','70e84fd60660f11e2b53bfe1e207050f'),
    ('public.academy_create_session(uuid, uuid, date, uuid, timestamp with time zone, timestamp with time zone)','60382fbbd68101896f8b4a752928e8f8','3e321b171501ec71e9352f94af21ff75'),
    ('public.academy_delete_note(uuid, uuid, bigint)','0d1f79a38247ae23a0c25b30f38ba06a','ae4e48fe006db67377b5f7c4c5b4d6d1'),
    ('public.academy_end_assignment(uuid, text, uuid, date, bigint)','633af5d0b22a1a2aa53a7412e0240444','c01968bb0151dd5a35c4e0451b14d9aa'),
    ('public.academy_end_schedule_rule(uuid, uuid, date, bigint)','0c9cc042f3a237939dde9cc85f75b2b0','fa1531189b28ad4aa2f0c2f831224910'),
    ('public.academy_generate_sessions(uuid, uuid, date, date)','d41510effc0415a3d61a21a083bba585','3a1b9d50173fe235eb5d90e561654339'),
    ('public.academy_issue_invitation(uuid, text, text, uuid, text, date, boolean)','2aff1e240a3276c280698f92aea1528e','64e92e46dabe31c6230f675a5d8b3c18'),
    ('public.academy_list_invitations(uuid)','76d27e8d3045d3bc462ddd7d0e5cbda0','33917a094f1175a4ca18f753839c27bd'),
    ('public.academy_mark_attendance(uuid, uuid, uuid, text, bigint, uuid, text)','d8f250180b7bc8e7d7fc526b610e1f8e','859d73eddbb205b3cc4613c35e12d172'),
    ('public.academy_publish_note(uuid, uuid, bigint)','dc908c4fba25bc7c432745ae61c515c9','ae4e48fe006db67377b5f7c4c5b4d6d1'),
    ('public.academy_revoke_guardian(uuid, uuid)','a2c54534990d70c3c81b102febbacc9a','4d7898e8655860841fde794d733da7d0'),
    ('public.academy_revoke_invitation(uuid, uuid)','cea41fab849a05e352e36a5de19c9ae6','ecba21ede3e0fe7e596e2f9156c53256'),
    ('public.academy_revoke_session_coach(uuid, uuid, uuid)','84735998384d94a8750b4ba2c0d390e8','2cb485844724314a801ef90aab39aea4'),
    ('public.academy_save_coach(uuid, text, uuid, bigint, uuid, boolean)','af19dc5e07a3eea2d378c9bd526e2aa3','3d2548f57fe399f5e57ff43f61ba8105'),
    ('public.academy_save_group(uuid, text, text, smallint, text, uuid, bigint, boolean)','7e569c0e9f0b676d08bbec88056f0ddb','e3553d67b83f148d04ecc50e5085482d'),
    ('public.academy_save_note(uuid, uuid, text, uuid, uuid, bigint)','f0890159fa0a2955812aa7162fd3d520','6dbd04178ba4d119c676edb7cfec9bf8'),
    ('public.academy_save_swimmer(uuid, text, text, text, uuid, bigint, boolean)','0a3d9eb098d795e3e94b81a83be73410','5a6f7298409ccef64eaeb365ba9f7f62'),
    ('public.academy_schedule_rule(uuid, uuid, smallint, time without time zone, time without time zone, date, date)','6104d061824a7df8c10bf2fa82a36bb5','031c2c7230b64e9b4e39251033a98fbe'),
    ('public.academy_session_status(uuid, uuid, text, bigint)','365bddbbf54c9473d3e9769ed39d7028','0ff93a9991741f2677afc872b1a2f8c3'),
    ('public.academy_set_membership(uuid, uuid, text, boolean)','52683d94746c0c0d874b6efb9af77660','58b331eb58a26998676d69925371d58c'),
    ('public.academy_substitute_coach(uuid, uuid, uuid, uuid, boolean, text)','17be9827e3bed1f010f82f2ce2621951','70568af13e921fd97de255756d6c5b3a'),
    ('public.academy_transfer_swimmer(uuid, uuid, uuid, date, date)','fc20ec392b0836bcfc36a773a462ea08','5c0f1702214e47ef24c3114e58101fc3')
  ) as expected(signature,body_hash,api_hash) loop
    select md5(prosrc),md5(pg_get_function_arguments(oid)||'|'||pg_get_function_result(oid)) into actual_hash,actual_api_hash from pg_catalog.pg_proc p where oid=to_regprocedure(routine.signature) and prosecdef
      and proconfig @> array['search_path=""']
      and has_function_privilege('authenticated',p.oid,'EXECUTE')
      and has_function_privilege('service_role',p.oid,'EXECUTE')
      and not has_function_privilege('anon',p.oid,'EXECUTE')
      and not exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
        where a.grantee=0 and a.privilege_type='EXECUTE');
    if actual_hash is distinct from routine.body_hash or actual_api_hash is distinct from routine.api_hash then
      raise exception 'Audited RPC definition changed: %',routine.signature using errcode='23514';
    end if;
  end loop;
end $preflight$;

-- academy_accept_invitation
alter function public.academy_accept_invitation(text) set schema private;
revoke all on function private.academy_accept_invitation(text) from public, anon, authenticated, service_role;
grant execute on function private.academy_accept_invitation(text) to authenticated, service_role;

create function public.academy_accept_invitation(p_token text)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_accept_invitation(p_token); $wrapper$;
revoke all on function public.academy_accept_invitation(text) from public, anon, authenticated, service_role;
grant execute on function public.academy_accept_invitation(text) to authenticated, service_role;

-- academy_amend_roster
alter function public.academy_amend_roster(uuid, uuid, uuid, boolean, text) set schema private;
revoke all on function private.academy_amend_roster(uuid, uuid, uuid, boolean, text) from public, anon, authenticated, service_role;
grant execute on function private.academy_amend_roster(uuid, uuid, uuid, boolean, text) to authenticated, service_role;

create function public.academy_amend_roster(p_academy uuid, p_session uuid, p_swimmer uuid, p_withdraw boolean, p_reason text)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_amend_roster(p_academy, p_session, p_swimmer, p_withdraw, p_reason); $wrapper$;
revoke all on function public.academy_amend_roster(uuid, uuid, uuid, boolean, text) from public, anon, authenticated, service_role;
grant execute on function public.academy_amend_roster(uuid, uuid, uuid, boolean, text) to authenticated, service_role;

-- academy_assign_coach
alter function public.academy_assign_coach(uuid, uuid, uuid, date, date, boolean) set schema private;
revoke all on function private.academy_assign_coach(uuid, uuid, uuid, date, date, boolean) from public, anon, authenticated, service_role;
grant execute on function private.academy_assign_coach(uuid, uuid, uuid, date, date, boolean) to authenticated, service_role;

create function public.academy_assign_coach(p_academy uuid, p_group uuid, p_coach uuid, p_from date, p_until date DEFAULT NULL::date, p_primary boolean DEFAULT false)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_assign_coach(p_academy, p_group, p_coach, p_from, p_until, p_primary); $wrapper$;
revoke all on function public.academy_assign_coach(uuid, uuid, uuid, date, date, boolean) from public, anon, authenticated, service_role;
grant execute on function public.academy_assign_coach(uuid, uuid, uuid, date, date, boolean) to authenticated, service_role;

-- academy_create_session
alter function public.academy_create_session(uuid, uuid, date, uuid, timestamp with time zone, timestamp with time zone) set schema private;
revoke all on function private.academy_create_session(uuid, uuid, date, uuid, timestamp with time zone, timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function private.academy_create_session(uuid, uuid, date, uuid, timestamp with time zone, timestamp with time zone) to authenticated, service_role;

create function public.academy_create_session(p_academy uuid, p_group uuid, p_day date, p_rule uuid DEFAULT NULL::uuid, p_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_end timestamp with time zone DEFAULT NULL::timestamp with time zone)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_create_session(p_academy, p_group, p_day, p_rule, p_start, p_end); $wrapper$;
revoke all on function public.academy_create_session(uuid, uuid, date, uuid, timestamp with time zone, timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.academy_create_session(uuid, uuid, date, uuid, timestamp with time zone, timestamp with time zone) to authenticated, service_role;

-- academy_delete_note
alter function public.academy_delete_note(uuid, uuid, bigint) set schema private;
revoke all on function private.academy_delete_note(uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function private.academy_delete_note(uuid, uuid, bigint) to authenticated, service_role;

create function public.academy_delete_note(p_academy uuid, p_note uuid, p_expected bigint)
returns void
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_delete_note(p_academy, p_note, p_expected); $wrapper$;
revoke all on function public.academy_delete_note(uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.academy_delete_note(uuid, uuid, bigint) to authenticated, service_role;

-- academy_end_assignment
alter function public.academy_end_assignment(uuid, text, uuid, date, bigint) set schema private;
revoke all on function private.academy_end_assignment(uuid, text, uuid, date, bigint) from public, anon, authenticated, service_role;
grant execute on function private.academy_end_assignment(uuid, text, uuid, date, bigint) to authenticated, service_role;

create function public.academy_end_assignment(p_academy uuid, p_kind text, p_id uuid, p_until date, p_expected bigint)
returns void
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_end_assignment(p_academy, p_kind, p_id, p_until, p_expected); $wrapper$;
revoke all on function public.academy_end_assignment(uuid, text, uuid, date, bigint) from public, anon, authenticated, service_role;
grant execute on function public.academy_end_assignment(uuid, text, uuid, date, bigint) to authenticated, service_role;

-- academy_end_schedule_rule
alter function public.academy_end_schedule_rule(uuid, uuid, date, bigint) set schema private;
revoke all on function private.academy_end_schedule_rule(uuid, uuid, date, bigint) from public, anon, authenticated, service_role;
grant execute on function private.academy_end_schedule_rule(uuid, uuid, date, bigint) to authenticated, service_role;

create function public.academy_end_schedule_rule(p_academy uuid, p_id uuid, p_until date, p_expected bigint)
returns void
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_end_schedule_rule(p_academy, p_id, p_until, p_expected); $wrapper$;
revoke all on function public.academy_end_schedule_rule(uuid, uuid, date, bigint) from public, anon, authenticated, service_role;
grant execute on function public.academy_end_schedule_rule(uuid, uuid, date, bigint) to authenticated, service_role;

-- academy_generate_sessions
alter function public.academy_generate_sessions(uuid, uuid, date, date) set schema private;
revoke all on function private.academy_generate_sessions(uuid, uuid, date, date) from public, anon, authenticated, service_role;
grant execute on function private.academy_generate_sessions(uuid, uuid, date, date) to authenticated, service_role;

create function public.academy_generate_sessions(p_academy uuid, p_group uuid, p_from date, p_until date)
returns SETOF uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_generate_sessions(p_academy, p_group, p_from, p_until); $wrapper$;
revoke all on function public.academy_generate_sessions(uuid, uuid, date, date) from public, anon, authenticated, service_role;
grant execute on function public.academy_generate_sessions(uuid, uuid, date, date) to authenticated, service_role;

-- academy_issue_invitation
alter function public.academy_issue_invitation(uuid, text, text, uuid, text, date, boolean) set schema private;
revoke all on function private.academy_issue_invitation(uuid, text, text, uuid, text, date, boolean) from public, anon, authenticated, service_role;
grant execute on function private.academy_issue_invitation(uuid, text, text, uuid, text, date, boolean) to authenticated, service_role;

create function public.academy_issue_invitation(p_academy uuid, p_email text, p_role text, p_swimmer uuid DEFAULT NULL::uuid, p_relationship text DEFAULT NULL::text, p_history_from date DEFAULT NULL::date, p_relationship_verified boolean DEFAULT false)
returns TABLE(invitation_id uuid, token text, expires_at timestamp with time zone)
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_issue_invitation(p_academy, p_email, p_role, p_swimmer, p_relationship, p_history_from, p_relationship_verified); $wrapper$;
revoke all on function public.academy_issue_invitation(uuid, text, text, uuid, text, date, boolean) from public, anon, authenticated, service_role;
grant execute on function public.academy_issue_invitation(uuid, text, text, uuid, text, date, boolean) to authenticated, service_role;

-- academy_list_invitations
alter function public.academy_list_invitations(uuid) set schema private;
revoke all on function private.academy_list_invitations(uuid) from public, anon, authenticated, service_role;
grant execute on function private.academy_list_invitations(uuid) to authenticated, service_role;

create function public.academy_list_invitations(p_academy uuid)
returns TABLE(id uuid, recipient text, role text, status text, expires_at timestamp with time zone)
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_list_invitations(p_academy); $wrapper$;
revoke all on function public.academy_list_invitations(uuid) from public, anon, authenticated, service_role;
grant execute on function public.academy_list_invitations(uuid) to authenticated, service_role;

-- academy_mark_attendance
alter function public.academy_mark_attendance(uuid, uuid, uuid, text, bigint, uuid, text) set schema private;
revoke all on function private.academy_mark_attendance(uuid, uuid, uuid, text, bigint, uuid, text) from public, anon, authenticated, service_role;
grant execute on function private.academy_mark_attendance(uuid, uuid, uuid, text, bigint, uuid, text) to authenticated, service_role;

create function public.academy_mark_attendance(p_academy uuid, p_session uuid, p_swimmer uuid, p_status text, p_expected bigint, p_request uuid, p_reason text DEFAULT NULL::text)
returns jsonb
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_mark_attendance(p_academy, p_session, p_swimmer, p_status, p_expected, p_request, p_reason); $wrapper$;
revoke all on function public.academy_mark_attendance(uuid, uuid, uuid, text, bigint, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.academy_mark_attendance(uuid, uuid, uuid, text, bigint, uuid, text) to authenticated, service_role;

-- academy_publish_note
alter function public.academy_publish_note(uuid, uuid, bigint) set schema private;
revoke all on function private.academy_publish_note(uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function private.academy_publish_note(uuid, uuid, bigint) to authenticated, service_role;

create function public.academy_publish_note(p_academy uuid, p_note uuid, p_expected bigint)
returns void
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_publish_note(p_academy, p_note, p_expected); $wrapper$;
revoke all on function public.academy_publish_note(uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.academy_publish_note(uuid, uuid, bigint) to authenticated, service_role;

-- academy_revoke_guardian
alter function public.academy_revoke_guardian(uuid, uuid) set schema private;
revoke all on function private.academy_revoke_guardian(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function private.academy_revoke_guardian(uuid, uuid) to authenticated, service_role;

create function public.academy_revoke_guardian(p_academy uuid, p_relationship uuid)
returns void
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_revoke_guardian(p_academy, p_relationship); $wrapper$;
revoke all on function public.academy_revoke_guardian(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.academy_revoke_guardian(uuid, uuid) to authenticated, service_role;

-- academy_revoke_invitation
alter function public.academy_revoke_invitation(uuid, uuid) set schema private;
revoke all on function private.academy_revoke_invitation(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function private.academy_revoke_invitation(uuid, uuid) to authenticated, service_role;

create function public.academy_revoke_invitation(p_academy uuid, p_invitation uuid)
returns void
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_revoke_invitation(p_academy, p_invitation); $wrapper$;
revoke all on function public.academy_revoke_invitation(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.academy_revoke_invitation(uuid, uuid) to authenticated, service_role;

-- academy_revoke_session_coach
alter function public.academy_revoke_session_coach(uuid, uuid, uuid) set schema private;
revoke all on function private.academy_revoke_session_coach(uuid, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function private.academy_revoke_session_coach(uuid, uuid, uuid) to authenticated, service_role;

create function public.academy_revoke_session_coach(p_academy uuid, p_session uuid, p_coach uuid)
returns void
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_revoke_session_coach(p_academy, p_session, p_coach); $wrapper$;
revoke all on function public.academy_revoke_session_coach(uuid, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.academy_revoke_session_coach(uuid, uuid, uuid) to authenticated, service_role;

-- academy_save_coach
alter function public.academy_save_coach(uuid, text, uuid, bigint, uuid, boolean) set schema private;
revoke all on function private.academy_save_coach(uuid, text, uuid, bigint, uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function private.academy_save_coach(uuid, text, uuid, bigint, uuid, boolean) to authenticated, service_role;

create function public.academy_save_coach(p_academy uuid, p_name text, p_id uuid DEFAULT NULL::uuid, p_expected bigint DEFAULT NULL::bigint, p_membership uuid DEFAULT NULL::uuid, p_archive boolean DEFAULT false)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_save_coach(p_academy, p_name, p_id, p_expected, p_membership, p_archive); $wrapper$;
revoke all on function public.academy_save_coach(uuid, text, uuid, bigint, uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.academy_save_coach(uuid, text, uuid, bigint, uuid, boolean) to authenticated, service_role;

-- academy_save_group
alter function public.academy_save_group(uuid, text, text, smallint, text, uuid, bigint, boolean) set schema private;
revoke all on function private.academy_save_group(uuid, text, text, smallint, text, uuid, bigint, boolean) from public, anon, authenticated, service_role;
grant execute on function private.academy_save_group(uuid, text, text, smallint, text, uuid, bigint, boolean) to authenticated, service_role;

create function public.academy_save_group(p_academy uuid, p_name text, p_level text, p_capacity smallint, p_schedule text DEFAULT NULL::text, p_id uuid DEFAULT NULL::uuid, p_expected bigint DEFAULT NULL::bigint, p_archive boolean DEFAULT false)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_save_group(p_academy, p_name, p_level, p_capacity, p_schedule, p_id, p_expected, p_archive); $wrapper$;
revoke all on function public.academy_save_group(uuid, text, text, smallint, text, uuid, bigint, boolean) from public, anon, authenticated, service_role;
grant execute on function public.academy_save_group(uuid, text, text, smallint, text, uuid, bigint, boolean) to authenticated, service_role;

-- academy_save_note
alter function public.academy_save_note(uuid, uuid, text, uuid, uuid, bigint) set schema private;
revoke all on function private.academy_save_note(uuid, uuid, text, uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function private.academy_save_note(uuid, uuid, text, uuid, uuid, bigint) to authenticated, service_role;

create function public.academy_save_note(p_academy uuid, p_swimmer uuid, p_body text, p_session uuid DEFAULT NULL::uuid, p_id uuid DEFAULT NULL::uuid, p_expected bigint DEFAULT NULL::bigint)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_save_note(p_academy, p_swimmer, p_body, p_session, p_id, p_expected); $wrapper$;
revoke all on function public.academy_save_note(uuid, uuid, text, uuid, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.academy_save_note(uuid, uuid, text, uuid, uuid, bigint) to authenticated, service_role;

-- academy_save_swimmer
alter function public.academy_save_swimmer(uuid, text, text, text, uuid, bigint, boolean) set schema private;
revoke all on function private.academy_save_swimmer(uuid, text, text, text, uuid, bigint, boolean) from public, anon, authenticated, service_role;
grant execute on function private.academy_save_swimmer(uuid, text, text, text, uuid, bigint, boolean) to authenticated, service_role;

create function public.academy_save_swimmer(p_academy uuid, p_name text, p_level text, p_status text DEFAULT 'active'::text, p_id uuid DEFAULT NULL::uuid, p_expected bigint DEFAULT NULL::bigint, p_archive boolean DEFAULT false)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_save_swimmer(p_academy, p_name, p_level, p_status, p_id, p_expected, p_archive); $wrapper$;
revoke all on function public.academy_save_swimmer(uuid, text, text, text, uuid, bigint, boolean) from public, anon, authenticated, service_role;
grant execute on function public.academy_save_swimmer(uuid, text, text, text, uuid, bigint, boolean) to authenticated, service_role;

-- academy_schedule_rule
alter function public.academy_schedule_rule(uuid, uuid, smallint, time without time zone, time without time zone, date, date) set schema private;
revoke all on function private.academy_schedule_rule(uuid, uuid, smallint, time without time zone, time without time zone, date, date) from public, anon, authenticated, service_role;
grant execute on function private.academy_schedule_rule(uuid, uuid, smallint, time without time zone, time without time zone, date, date) to authenticated, service_role;

create function public.academy_schedule_rule(p_academy uuid, p_group uuid, p_weekday smallint, p_start time without time zone, p_end time without time zone, p_from date, p_until date DEFAULT NULL::date)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_schedule_rule(p_academy, p_group, p_weekday, p_start, p_end, p_from, p_until); $wrapper$;
revoke all on function public.academy_schedule_rule(uuid, uuid, smallint, time without time zone, time without time zone, date, date) from public, anon, authenticated, service_role;
grant execute on function public.academy_schedule_rule(uuid, uuid, smallint, time without time zone, time without time zone, date, date) to authenticated, service_role;

-- academy_session_status
alter function public.academy_session_status(uuid, uuid, text, bigint) set schema private;
revoke all on function private.academy_session_status(uuid, uuid, text, bigint) from public, anon, authenticated, service_role;
grant execute on function private.academy_session_status(uuid, uuid, text, bigint) to authenticated, service_role;

create function public.academy_session_status(p_academy uuid, p_session uuid, p_status text, p_expected bigint)
returns void
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_session_status(p_academy, p_session, p_status, p_expected); $wrapper$;
revoke all on function public.academy_session_status(uuid, uuid, text, bigint) from public, anon, authenticated, service_role;
grant execute on function public.academy_session_status(uuid, uuid, text, bigint) to authenticated, service_role;

-- academy_set_membership
alter function public.academy_set_membership(uuid, uuid, text, boolean) set schema private;
revoke all on function private.academy_set_membership(uuid, uuid, text, boolean) from public, anon, authenticated, service_role;
grant execute on function private.academy_set_membership(uuid, uuid, text, boolean) to authenticated, service_role;

create function public.academy_set_membership(p_academy uuid, p_profile uuid, p_role text, p_active boolean)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_set_membership(p_academy, p_profile, p_role, p_active); $wrapper$;
revoke all on function public.academy_set_membership(uuid, uuid, text, boolean) from public, anon, authenticated, service_role;
grant execute on function public.academy_set_membership(uuid, uuid, text, boolean) to authenticated, service_role;

-- academy_substitute_coach
alter function public.academy_substitute_coach(uuid, uuid, uuid, uuid, boolean, text) set schema private;
revoke all on function private.academy_substitute_coach(uuid, uuid, uuid, uuid, boolean, text) from public, anon, authenticated, service_role;
grant execute on function private.academy_substitute_coach(uuid, uuid, uuid, uuid, boolean, text) to authenticated, service_role;

create function public.academy_substitute_coach(p_academy uuid, p_session uuid, p_coach uuid, p_replace uuid, p_primary boolean, p_reason text)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_substitute_coach(p_academy, p_session, p_coach, p_replace, p_primary, p_reason); $wrapper$;
revoke all on function public.academy_substitute_coach(uuid, uuid, uuid, uuid, boolean, text) from public, anon, authenticated, service_role;
grant execute on function public.academy_substitute_coach(uuid, uuid, uuid, uuid, boolean, text) to authenticated, service_role;

-- academy_transfer_swimmer
alter function public.academy_transfer_swimmer(uuid, uuid, uuid, date, date) set schema private;
revoke all on function private.academy_transfer_swimmer(uuid, uuid, uuid, date, date) from public, anon, authenticated, service_role;
grant execute on function private.academy_transfer_swimmer(uuid, uuid, uuid, date, date) to authenticated, service_role;

create function public.academy_transfer_swimmer(p_academy uuid, p_swimmer uuid, p_group uuid, p_from date, p_until date DEFAULT NULL::date)
returns uuid
language sql security invoker set search_path=''
as $wrapper$ select * from private.academy_transfer_swimmer(p_academy, p_swimmer, p_group, p_from, p_until); $wrapper$;
revoke all on function public.academy_transfer_swimmer(uuid, uuid, uuid, date, date) from public, anon, authenticated, service_role;
grant execute on function public.academy_transfer_swimmer(uuid, uuid, uuid, date, date) to authenticated, service_role;

-- Deny unauthorized callers before note lookup, including absent-note probes.
create or replace function private.academy_delete_note(p_academy uuid,p_note uuid,p_expected bigint)
returns void language plpgsql security definer set search_path=''
as $note$
declare note public.swimmer_notes; actor uuid;
begin
  perform private.lock_academy(p_academy);
  actor := private.actor_membership(p_academy);
  if actor is null or not (private.has_role(p_academy,'admin') or private.has_role(p_academy,'coach')) then
    raise exception 'Note operation not permitted' using errcode='42501';
  end if;
  select * into note from public.swimmer_notes
    where academy_id=p_academy and id=p_note
      and (private.has_role(p_academy,'admin')
        or (author_membership_id=actor and private.coach_swimmer(p_academy,swimmer_id)));
  if not found then raise exception 'Note operation not permitted' using errcode='42501'; end if;
  update public.swimmer_notes set deleted_at=clock_timestamp()
    where academy_id=p_academy and id=note.id and row_version=p_expected;
  if not found then raise exception 'Stale note version' using errcode='40001'; end if;
end $note$;

notify pgrst, 'reload schema';
commit;
