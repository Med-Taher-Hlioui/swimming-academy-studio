-- Phase 6.8 document expiry. Run only against the disposable local Supabase database.
begin;
set local timezone = 'Africa/Tunis';
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_temp;
select no_plan();

create temporary table fixture_ids (name text primary key,id uuid not null default gen_random_uuid());
grant select,insert on fixture_ids to authenticated,anon;
grant usage on schema extensions to authenticated,anon;
create function pg_temp.fixture(p_name text) returns uuid language sql stable
as $$ select id from pg_temp.fixture_ids where name = p_name $$;
create function pg_temp.act(p_name text) returns text language sql
as $$ select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture(p_name),'role','authenticated')::text,true) $$;
create function pg_temp.doc_version(p_type text) returns bigint language sql stable
as $$ select row_version from public.academy_admin_registration_document_statuses
  where academy_id = pg_temp.fixture('academy_a') and swimmer_id = pg_temp.fixture('swimmer_a') and document_type = p_type $$;
grant execute on function pg_temp.fixture(text),pg_temp.act(text),pg_temp.doc_version(text) to authenticated,anon;

select has_column('private','registration_document_statuses','valid_until','Document statuses have an optional expiry date');
select col_is_null('private','registration_document_statuses','valid_until','Expiry date is optional');

insert into fixture_ids(name) values ('admin_a'),('admin_b'),('coach_a'),('parent_a'),('parent_b');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,raw_app_meta_data,raw_user_meta_data)
  select id,name || '@academy.invalid',clock_timestamp(),false,'{}','{}' from fixture_ids;
insert into public.profiles(id,display_name) select id,'Synthetic ' || name from fixture_ids;
insert into fixture_ids(name,id) values
  ('academy_a',public.academy_bootstrap('synthetic-doc-a','Synthetic Documents A',pg_temp.fixture('admin_a'),'Synthetic Admin A')),
  ('academy_b',public.academy_bootstrap('synthetic-doc-b','Synthetic Documents B',pg_temp.fixture('admin_b'),'Synthetic Admin B'));
select pg_temp.act('admin_a');
insert into fixture_ids(name,id) values
  ('coach_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_a'),'coach',true)),
  ('parent_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_a'),'parent',true)),
  ('parent_member_b',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_b'),'parent',true)),
  ('swimmer_a',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Swimmer A','beginner'));
insert into fixture_ids(name,id) select 'admin_member_a',id from public.academy_memberships
  where academy_id = pg_temp.fixture('academy_a') and profile_id = pg_temp.fixture('admin_a') and role = 'admin';
insert into public.guardian_swimmers(academy_id,parent_membership_id,swimmer_id,relationship,verified_at,verified_by_membership_id,history_visible_from)
values(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_member_a'),pg_temp.fixture('swimmer_a'),'parent',
  clock_timestamp(),pg_temp.fixture('admin_member_a'),current_date);

set local role authenticated;
select pg_temp.act('admin_a');
insert into fixture_ids(name,id) values
  ('certificate',public.academy_save_document_status(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'certificate',null,'received')),
  ('consent',public.academy_save_document_status(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'photo_consent',null,'received'));

-- Admin writes
select is(public.academy_save_document_expiry(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'certificate',pg_temp.doc_version('certificate'),'2027-06-30'),
  pg_temp.fixture('certificate'),'Admin sets a certificate expiry date');
select is((select valid_until from public.academy_admin_registration_document_statuses where id = pg_temp.fixture('certificate')),
  '2027-06-30'::date,'Admin view exposes the expiry date');
select throws_ok(format('select public.academy_save_document_expiry(%L,%L,%L,%s,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'certificate',pg_temp.doc_version('certificate')-1,'2027-07-31'),'40001',null,'A stale version is rejected');
select throws_ok(format('select public.academy_save_document_expiry(%L,%L,%L,%s,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'photo_consent',pg_temp.doc_version('photo_consent'),'2027-07-31'),'23514',null,'A non-expiring document type refuses an expiry date');
select throws_ok(format('select public.academy_save_document_expiry(%L,%L,%L,%s,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'insurance',1,'2027-07-31'),'40001',null,'An expiry date needs an existing status record');

-- Publication rules
select lives_ok(format('select public.academy_publish_subscription_record(%L,%L,%L,%s,true)',pg_temp.fixture('academy_a'),'document',
  pg_temp.fixture('certificate'),pg_temp.doc_version('certificate')),'Admin publishes the certificate status');
select public.academy_save_document_expiry(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'certificate',pg_temp.doc_version('certificate'),'2027-09-30');
select is((select parent_visible from public.academy_admin_registration_document_statuses where id = pg_temp.fixture('certificate')),
  false,'Changing the expiry date unpublishes the record');
select public.academy_publish_subscription_record(pg_temp.fixture('academy_a'),'document',pg_temp.fixture('certificate'),pg_temp.doc_version('certificate'),true);

-- Parent reads
select pg_temp.act('parent_a');
select results_eq($$select document_type,status,valid_until from public.academy_parent_document_statuses(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'))$$,
  $$values ('certificate'::text,'received'::text,'2027-09-30'::date)$$,'Parent sees only the published status, with its expiry date');
select results_eq($$select document_type,status from public.academy_parent_documents(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'))$$,
  $$values ('certificate'::text,'received'::text)$$,'The previous Parent function is unchanged');
select is_empty($$select * from public.academy_admin_registration_document_statuses where academy_id = pg_temp.fixture('academy_a')$$,
  'Parent cannot read the Admin document view');
select throws_ok(format('select public.academy_save_document_expiry(%L,%L,%L,%s,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'certificate',3,'2028-01-01'),'42501',null,'Parent cannot set an expiry date');

select pg_temp.act('parent_b');
select is_empty($$select * from public.academy_parent_document_statuses(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'))$$,
  'Another family sees no document status for this child');

select pg_temp.act('coach_a');
select throws_ok(format('select public.academy_save_document_expiry(%L,%L,%L,%s,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'certificate',3,'2028-01-01'),'42501',null,'Coach cannot set an expiry date');

select pg_temp.act('admin_b');
select throws_ok(format('select public.academy_save_document_expiry(%L,%L,%L,%s,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'certificate',3,'2028-01-01'),'42501',null,'Another academy Admin cannot set an expiry date');
select is_empty($$select * from public.academy_parent_document_statuses(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'))$$,
  'Another academy Admin gets nothing from the Parent function');

reset role;
set local role anon;
select throws_ok(format('select public.academy_save_document_expiry(%L,%L,%L,%s,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'certificate',3,'2028-01-01'),'42501',null,'Anonymous callers cannot set an expiry date');
select throws_ok(format('select * from public.academy_parent_document_statuses(%L,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a')),
  '42501',null,'Anonymous callers cannot read Parent document statuses');

-- Clearing the date
reset role;
set local role authenticated;
select pg_temp.act('admin_a');
select lives_ok(format('select public.academy_save_document_expiry(%L,%L,%L,%s,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'certificate',pg_temp.doc_version('certificate')),'Admin clears an expiry date');
select is((select valid_until from public.academy_admin_registration_document_statuses where id = pg_temp.fixture('certificate')),
  null::date,'A cleared expiry date is NULL');

select * from finish();
rollback;
