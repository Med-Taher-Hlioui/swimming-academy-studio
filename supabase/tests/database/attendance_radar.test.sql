-- Phase 7 attendance radar. Run only against the disposable local Supabase database.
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
create function pg_temp.followup_version() returns bigint language sql stable
as $$ select row_version from public.academy_admin_attendance_followups where id = pg_temp.fixture('followup') $$;
grant execute on function pg_temp.fixture(text),pg_temp.act(text),pg_temp.followup_version() to authenticated,anon;

select has_table('private','attendance_alert_settings','Alert thresholds table exists');
select has_table('private','attendance_followups','Follow-up table exists');
select has_table('private','attendance_followup_events','Follow-up history table exists');

insert into fixture_ids(name) values ('admin_a'),('admin_b'),('coach_a'),('parent_a');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,raw_app_meta_data,raw_user_meta_data)
  select id,name || '@academy.invalid',clock_timestamp(),false,'{}','{}' from fixture_ids;
insert into public.profiles(id,display_name) select id,'Synthetic ' || name from fixture_ids;
insert into fixture_ids(name,id) values
  ('academy_a',public.academy_bootstrap('synthetic-radar-a','Synthetic Radar A',pg_temp.fixture('admin_a'),'Synthetic Admin A')),
  ('academy_b',public.academy_bootstrap('synthetic-radar-b','Synthetic Radar B',pg_temp.fixture('admin_b'),'Synthetic Admin B'));
select pg_temp.act('admin_a');
insert into fixture_ids(name,id) values
  ('coach_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_a'),'coach',true)),
  ('parent_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_a'),'parent',true)),
  ('swimmer_a',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Swimmer A','beginner'));
select pg_temp.act('admin_b');
insert into fixture_ids(name,id) values ('swimmer_b',public.academy_save_swimmer(pg_temp.fixture('academy_b'),'Synthetic Swimmer B','beginner'));

set local role authenticated;
select pg_temp.act('admin_a');

-- Thresholds
select is_empty($$select * from public.academy_admin_attendance_alert_settings$$,'No settings row means defaults');
select is(public.academy_save_attendance_alert_settings(pg_temp.fixture('academy_a'),null,3,70),1::bigint,'Admin creates thresholds');
select is(public.academy_save_attendance_alert_settings(pg_temp.fixture('academy_a'),1,2,60),2::bigint,'Admin updates thresholds with the current version');
select results_eq($$select consecutive_absences::int,minimum_rate::int,updated_by_name is not null from public.academy_admin_attendance_alert_settings$$,
  $$values (2,60,true)$$,'Thresholds and who changed them are readable by the Admin');
select throws_ok(format('select public.academy_save_attendance_alert_settings(%L,1,2,60)',pg_temp.fixture('academy_a')),'40001',null,'A stale threshold version is rejected');
select throws_ok(format('select public.academy_save_attendance_alert_settings(%L,2,1,60)',pg_temp.fixture('academy_a')),'23514',null,'Fewer than 2 consecutive absences is rejected');
select throws_ok(format('select public.academy_save_attendance_alert_settings(%L,2,2,101)',pg_temp.fixture('academy_a')),'23514',null,'A rate above 100 is rejected');
select throws_ok(format('select public.academy_save_attendance_alert_settings(%L,null,2,60)',pg_temp.fixture('academy_a')),'40001',null,'Thresholds cannot be created twice');

-- Follow-ups
insert into fixture_ids(name,id) values ('followup',public.academy_set_attendance_followup(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'consecutive_absences','11111111-1111-4111-8111-111111111111',null,'contacted','Appel au responsable'));
select results_eq($$select status,note,updated_by_name is not null from public.academy_admin_attendance_followups where id = pg_temp.fixture('followup')$$,
  $$values ('contacted'::text,'Appel au responsable'::text,true)$$,'Admin records a follow-up with its author');
select lives_ok(format('select public.academy_set_attendance_followup(%L,%L,%L,%L,%s,%L,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'consecutive_absences','11111111-1111-4111-8111-111111111111',pg_temp.followup_version(),'resolved'),'Admin resolves the follow-up');
select results_eq($$select previous_status,new_status,actor_name is not null from public.academy_admin_attendance_followup_events
  where followup_id = pg_temp.fixture('followup') order by created_at,id$$,
  $$values (null::text,'contacted'::text,true),('contacted','resolved',true)$$,'Each change appends exactly one history event');
select throws_ok(format('select public.academy_set_attendance_followup(%L,%L,%L,%L,1,%L,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'consecutive_absences','11111111-1111-4111-8111-111111111111','contacted'),'40001',null,'A stale follow-up version is rejected');
select throws_ok(format('select public.academy_set_attendance_followup(%L,%L,%L,%L,null,%L,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'consecutive_absences','11111111-1111-4111-8111-111111111111','contacted'),'23505',null,'The same alert cannot be created twice');
select throws_ok(format('select public.academy_set_attendance_followup(%L,%L,%L,%L,null,%L,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_b'),
  'low_rate','2026-12','contacted'),'23503',null,'A swimmer from another academy is rejected');
select throws_ok(format('select public.academy_set_attendance_followup(%L,%L,%L,%L,null,%L,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'low_rate','11111111-1111-4111-8111-111111111111','contacted'),'23514',null,'A low-rate alert needs a month key');
select throws_ok(format('select public.academy_set_attendance_followup(%L,%L,%L,%L,null,%L,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'low_rate','2026-12','called'),'23514',null,'Unknown follow-up statuses are rejected');
select lives_ok(format('select public.academy_set_attendance_followup(%L,%L,%L,%L,null,%L,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'low_rate','2026-12','to_contact','   '),'A low-rate alert can be tracked; a blank note is stored as no note');
select is((select note from public.academy_admin_attendance_followups where alert_kind = 'low_rate'),null,'Blank notes are not stored');

-- Other roles
select pg_temp.act('parent_a');
select is_empty($$select * from public.academy_admin_attendance_followups$$,'Parent cannot read follow-ups');
select is_empty($$select * from public.academy_admin_attendance_alert_settings$$,'Parent cannot read thresholds');
select throws_ok(format('select public.academy_set_attendance_followup(%L,%L,%L,%L,null,%L,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'low_rate','2026-11','contacted'),'42501',null,'Parent cannot write follow-ups');
select pg_temp.act('coach_a');
select is_empty($$select * from public.academy_admin_attendance_followup_events$$,'Coach cannot read follow-up history');
select throws_ok(format('select public.academy_save_attendance_alert_settings(%L,2,2,60)',pg_temp.fixture('academy_a')),'42501',null,'Coach cannot change thresholds');
select pg_temp.act('admin_b');
select is_empty($$select * from public.academy_admin_attendance_followups$$,'Another academy Admin sees no follow-ups');
select throws_ok(format('select public.academy_set_attendance_followup(%L,%L,%L,%L,null,%L,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'low_rate','2026-10','contacted'),'42501',null,'Another academy Admin cannot write follow-ups');
reset role;
set local role anon;
select throws_ok(format('select public.academy_save_attendance_alert_settings(%L,2,2,60)',pg_temp.fixture('academy_a')),'42501',null,'Anonymous callers cannot change thresholds');
select throws_ok($$select * from public.academy_admin_attendance_followups$$,'42501',null,'Anonymous callers cannot read follow-ups');

-- History is append-only, even for the database owner
reset role;
select throws_ok($$update private.attendance_followup_events set note = 'changed'$$,'42501',null,'History rows cannot be updated');
select throws_ok($$delete from private.attendance_followup_events$$,'42501',null,'History rows cannot be deleted');

select * from finish();
rollback;
