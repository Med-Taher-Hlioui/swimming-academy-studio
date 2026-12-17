-- Run only against the disposable local Supabase database.
begin;
set local timezone = 'Africa/Tunis';
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_temp;
select no_plan();

create temporary table fixture_ids (name text primary key,id uuid not null default gen_random_uuid());
create temporary table fixture_tokens (name text primary key,invitation_id uuid,token text,expires_at timestamptz);
grant select on fixture_ids,fixture_tokens to authenticated,anon;
grant usage on schema extensions to authenticated,anon;
create function pg_temp.fixture(p_name text) returns uuid language sql stable
as $$ select id from pg_temp.fixture_ids where name = p_name $$;
grant execute on function pg_temp.fixture(text) to authenticated,anon;

insert into fixture_ids(name) values
  ('admin_a'),('admin_b'),('coach_a'),('coach_b'),('parent_a'),('parent_b'),('outsider'),('unverified'),
  ('request_present'),('request_noop'),('request_absent'),('request_excused'),('request_unmark'),('request_closed');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,raw_app_meta_data,raw_user_meta_data)
  select id,name || '@academy.invalid',
    case when name = 'unverified' then null else clock_timestamp() end,false,'{}','{}'
  from fixture_ids where name in ('admin_a','admin_b','coach_a','coach_b','parent_a','parent_b','outsider','unverified');
insert into public.profiles(id,display_name)
  select id,'Synthetic ' || name from fixture_ids
  where name in ('admin_a','admin_b','coach_a','coach_b','parent_a','parent_b','outsider','unverified');

insert into fixture_ids(name,id) values
  ('academy_a',public.academy_bootstrap('synthetic-a','Synthetic Academy A',pg_temp.fixture('admin_a'),'Synthetic Admin A')),
  ('academy_b',public.academy_bootstrap('synthetic-b','Synthetic Academy B',pg_temp.fixture('admin_b'),'Synthetic Admin B'));
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('admin_a'),'role','authenticated')::text,true);
insert into fixture_ids(name,id) values
  ('coach_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_a'),'coach',true)),
  ('coach_member_b',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_b'),'coach',true)),
  ('parent_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_a'),'parent',true)),
  ('parent_member_b',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_b'),'parent',true));
insert into fixture_ids(name,id) select 'admin_member_a',id from public.academy_memberships
  where academy_id = pg_temp.fixture('academy_a') and profile_id = pg_temp.fixture('admin_a') and role = 'admin';
insert into fixture_ids(name,id) values
  ('coach_record_a',public.academy_save_coach(pg_temp.fixture('academy_a'),'Synthetic Coach A',p_membership => pg_temp.fixture('coach_member_a'))),
  ('coach_record_b',public.academy_save_coach(pg_temp.fixture('academy_a'),'Synthetic Coach B',p_membership => pg_temp.fixture('coach_member_b'))),
  ('swimmer_a',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Swimmer A','beginner')),
  ('swimmer_other',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Swimmer Other','beginner')),
  ('group_a',public.academy_save_group(pg_temp.fixture('academy_a'),'Synthetic Group A','beginner',1::smallint)),
  ('group_other',public.academy_save_group(pg_temp.fixture('academy_a'),'Synthetic Group Other','beginner',2::smallint));
select public.academy_assign_coach(pg_temp.fixture('academy_a'),pg_temp.fixture('group_a'),pg_temp.fixture('coach_record_a'),current_date-30,p_primary => true);
select public.academy_assign_coach(pg_temp.fixture('academy_a'),pg_temp.fixture('group_other'),pg_temp.fixture('coach_record_b'),current_date-30,p_primary => true);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),pg_temp.fixture('group_a'),current_date-30);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_other'),pg_temp.fixture('group_other'),current_date-30);
insert into fixture_ids(name,id) values
  ('session_today',public.academy_create_session(pg_temp.fixture('academy_a'),pg_temp.fixture('group_a'),current_date)),
  ('session_old',public.academy_create_session(pg_temp.fixture('academy_a'),pg_temp.fixture('group_a'),current_date-10)),
  ('session_other',public.academy_create_session(pg_temp.fixture('academy_a'),pg_temp.fixture('group_other'),current_date));
select public.academy_session_status(pg_temp.fixture('academy_a'),pg_temp.fixture('session_today'),'open',1);
insert into public.guardian_swimmers(academy_id,parent_membership_id,swimmer_id,relationship,verified_at,verified_by_membership_id,history_visible_from)
  values(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_member_a'),pg_temp.fixture('swimmer_a'),'parent',
    clock_timestamp(),pg_temp.fixture('admin_member_a'),current_date),
  (pg_temp.fixture('academy_a'),pg_temp.fixture('parent_member_b'),pg_temp.fixture('swimmer_other'),'parent',
    clock_timestamp(),pg_temp.fixture('admin_member_a'),current_date);
insert into fixture_ids(name,id) values
  ('note_internal',public.academy_save_note(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'Synthetic internal note')),
  ('note_public',public.academy_save_note(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'Synthetic parent-visible note'));
select public.academy_publish_note(pg_temp.fixture('academy_a'),pg_temp.fixture('note_public'),1);

select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('admin_b'),'role','authenticated')::text,true);
insert into fixture_ids(name,id) values
  ('foreign_swimmer',public.academy_save_swimmer(pg_temp.fixture('academy_b'),'Synthetic Foreign Swimmer','beginner')),
  ('foreign_group',public.academy_save_group(pg_temp.fixture('academy_b'),'Synthetic Foreign Group','beginner',8::smallint));
set constraints all immediate;
set constraints all deferred;


grant select on pg_temp.fixture_ids to service_role;
create temporary table audited_rpcs(name text, arguments text, result text, inputs text[], body_hash text, identity_types text);
insert into audited_rpcs
select p.proname,pg_get_function_arguments(p.oid),pg_get_function_result(p.oid),p.proargnames[1:p.pronargs],
  md5(impl.prosrc), (select string_agg(format_type(arg,null),',' order by ord) from unnest(p.proargtypes::oid[]) with ordinality args(arg,ord))
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
join pg_namespace hidden on hidden.nspname='private'
join pg_proc impl on impl.pronamespace=hidden.oid and impl.proname=p.proname and impl.proargtypes=p.proargtypes
where n.nspname='public' and p.proname in ('academy_accept_invitation','academy_amend_roster','academy_assign_coach','academy_create_session','academy_delete_note','academy_end_assignment','academy_end_schedule_rule','academy_generate_sessions','academy_issue_invitation','academy_list_invitations','academy_mark_attendance','academy_publish_note','academy_revoke_guardian','academy_revoke_invitation','academy_revoke_session_coach','academy_save_coach','academy_save_group','academy_save_note','academy_save_swimmer','academy_schedule_rule','academy_session_status','academy_set_membership','academy_substitute_coach','academy_transfer_swimmer');
grant select on audited_rpcs to authenticated,anon,service_role;
select is((select count(*) from audited_rpcs),24::bigint,'All audited RPCs retain matching private implementations');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE')),0::bigint,'No signed-in executable definer remains in the exposed public schema');
select is((select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where n.nspname in ('public','private') and a.grantee=0 and a.privilege_type='EXECUTE'),0::bigint,'No PUBLIC routine grants introduced');
select is((select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and c.relkind='r' and not c.relrowsecurity),0::bigint,'All operational tables retain RLS');
select ok(not has_schema_privilege('authenticated','private','CREATE') and not has_schema_privilege('authenticated','public','CREATE'),'Untrusted roles cannot create schema objects to hijack resolution');
select ok(not has_table_privilege('authenticated','public.swimmers','INSERT') and not has_table_privilege('service_role','private.guardian_contacts','INSERT'),'Controlled writes retain their table privilege boundary');
select ok(not has_function_privilege('authenticated','public.academy_bootstrap(text,text,uuid,text)','EXECUTE'),'Operator bootstrap remains unavailable to browser users');
select ok(has_schema_privilege('service_role','private','USAGE'),'Trusted server role can resolve existing RPC implementations');

-- Each probe uses a fictional Auth fixture without authority for the operation.
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('outsider'),'role','authenticated')::text,true);
-- The typed expressions below are compiled from the input type list, never from caller text.
create temporary table rpc_probes(name text, public_call text, private_call text);
insert into rpc_probes
select a.name,format('select public.%I(%s)',a.name,expr.args),format('select private.%I(%s)',a.name,expr.args)
from audited_rpcs a join pg_proc p on p.oid=to_regprocedure('public.'||a.name||'('||a.identity_types||')')
cross join lateral (select string_agg(case when a.inputs[ord]='p_academy' then quote_literal(pg_temp.fixture('academy_a'))||'::uuid' else 'NULL::'||format_type(arg,null) end,',' order by ord) args
 from unnest(p.proargtypes::oid[]) with ordinality v(arg,ord)) expr;
grant select on rpc_probes to authenticated,anon,service_role;
set local role authenticated;
select throws_ok(public_call,'42501',null,'Outsider denied through public '||name) from rpc_probes order by name;
select throws_ok(private_call,'42501',null,'Direct private invocation retains authorization for '||name) from rpc_probes order by name;
reset role;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('parent_a'),'role','authenticated')::text,true);
set local role authenticated;
select throws_ok(public_call,'42501',null,'Parent mutation denied for '||name) from rpc_probes order by name;
reset role;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('unverified'),'role','authenticated')::text,true);
set local role authenticated;
select throws_ok(public_call,'42501',null,'Unverified identity denied for '||name) from rpc_probes order by name;
reset role;
set local role anon;
select throws_ok(public_call,'42501',null,'Anonymous execution denied for '||name) from rpc_probes order by name;
reset role;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('admin_b'),'role','authenticated')::text,true);
set local role authenticated;
select throws_ok(public_call,'42501',null,'Foreign academy Admin denied for '||name) from rpc_probes order by name;
reset role;

-- User-editable claims never grant academy authority.
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('outsider'),'role','authenticated','user_metadata',jsonb_build_object('role','admin','academy_id',pg_temp.fixture('academy_a')))::text,true);
set local role authenticated;
select throws_ok($q$select public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Forbidden metadata promotion','beginner')$q$,'42501',null,'User metadata cannot escalate to academy Admin');
reset role;

-- Note lookups must not reveal presence to unauthorized callers.
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('outsider'),'role','authenticated')::text,true);
set local role authenticated;
select throws_ok($q$select public.academy_delete_note(pg_temp.fixture('academy_a'),pg_temp.fixture('note_internal'),1)$q$,'42501',null,'Outsider existing-note probe denied');
select throws_ok($q$select public.academy_delete_note(pg_temp.fixture('academy_a'),gen_random_uuid(),1)$q$,'42501',null,'Outsider missing-note probe returns same denial');
reset role;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('parent_a'),'role','authenticated')::text,true);
set local role authenticated;
select is((select count(*) from public.swimmer_notes where id=pg_temp.fixture('note_internal')),0::bigint,'Parent still cannot read internal notes');
select is((select count(*) from public.swimmer_notes where id=pg_temp.fixture('note_public')),1::bigint,'Parent published-note visibility is preserved');
select throws_ok($q$select public.academy_delete_note(pg_temp.fixture('academy_a'),gen_random_uuid(),1)$q$,'42501',null,'Parent cannot probe missing notes');
reset role;

-- Assigned coaches retain author-scoped note mutation rights.
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('coach_a'),'role','authenticated')::text,true);
set local role authenticated;
select lives_ok($q$select set_config('shark.test.coach_note',public.academy_save_note(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'Synthetic coach-owned note')::text,true)$q$,'Assigned Coach can create an internal note');
select lives_ok($q$select public.academy_delete_note(pg_temp.fixture('academy_a'),current_setting('shark.test.coach_note')::uuid,1)$q$,'Assigned Coach can delete their own note');
reset role;

-- Temp objects and literal SQL-looking names must not change privileged resolution.
create temporary table swimmers(id uuid);
grant all on pg_temp.swimmers to authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('admin_a'),'role','authenticated')::text,true);
set local role authenticated;
select lives_ok($q$select public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic SQL-looking name ''; drop table public.groups; --','beginner')$q$,'Admin defaulted call remains a literal typed insert');
select is((select count(*) from pg_temp.swimmers),0::bigint,'Shadow temp table receives no privileged writes');
select ok(to_regclass('public.groups') is not null,'SQL-looking data does not execute DDL');
select is((select count(*) from public.academy_list_invitations(pg_temp.fixture('academy_a'))),0::bigint,'Table-returning invitation wrapper preserves results');
select lives_ok($q$select public.academy_delete_note(pg_temp.fixture('academy_a'),pg_temp.fixture('note_internal'),1)$q$,'Authorized Admin can delete a note through the invoker wrapper');
reset role;
select ok((select deleted_at is not null from public.swimmer_notes where id=pg_temp.fixture('note_internal')),'Successful mutation persists within the transaction');
select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture('admin_a'),'role','authenticated')::text,true);
set local role service_role;
select lives_ok($q$select public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic trusted server call','beginner')$q$,'Trusted server role preserves the existing verified-actor RPC contract');
reset role;
select * from finish();
rollback;
