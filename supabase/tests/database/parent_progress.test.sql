-- Phase 10 Parent progress and notifications. Run only against the disposable local Supabase database.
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
create function pg_temp.result_version(p_name text) returns bigint language sql stable
as $$ select row_version from public.swim_results where id = pg_temp.fixture(p_name) $$;
grant execute on function pg_temp.fixture(text),pg_temp.act(text),pg_temp.result_version(text) to authenticated,anon;

-- Fixtures: one academy with a coach, two families (A has two guardians), a parent without a verified child, and a second academy.
insert into fixture_ids(name) values ('admin_a'),('admin_b'),('coach_a'),('parent_a'),('parent_a2'),('parent_c'),('parent_unverified');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,raw_app_meta_data,raw_user_meta_data)
  select id,name || '@academy.invalid',clock_timestamp(),false,'{}','{}' from fixture_ids;
insert into public.profiles(id,display_name) select id,'Synthetic ' || name from fixture_ids;
insert into fixture_ids(name,id) values
  ('academy_a',public.academy_bootstrap('synthetic-parent-a','Synthetic Parent Academy A',pg_temp.fixture('admin_a'),'Synthetic Admin A')),
  ('academy_b',public.academy_bootstrap('synthetic-parent-b','Synthetic Parent Academy B',pg_temp.fixture('admin_b'),'Synthetic Admin B'));
select pg_temp.act('admin_a');
insert into fixture_ids(name,id) values
  ('coach_member',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_a'),'coach',true)),
  ('parent_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_a'),'parent',true)),
  ('parent_member_a2',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_a2'),'parent',true)),
  ('parent_member_c',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_c'),'parent',true)),
  ('parent_member_unverified',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_unverified'),'parent',true)),
  ('swimmer_a',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Child A','beginner')),
  ('swimmer_c',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Child C','beginner')),
  ('group',public.academy_save_group(pg_temp.fixture('academy_a'),'Synthetic Group','beginner',10::smallint));
insert into fixture_ids(name,id) values
  ('coach_card',public.academy_save_coach(pg_temp.fixture('academy_a'),'Synthetic Coach',p_membership => pg_temp.fixture('coach_member')));
select public.academy_assign_coach(pg_temp.fixture('academy_a'),pg_temp.fixture('group'),pg_temp.fixture('coach_card'),current_date - 60,null,true);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),pg_temp.fixture('group'),current_date - 60);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_c'),pg_temp.fixture('group'),current_date - 60);
insert into fixture_ids(name,id) select 'admin_member_a',id from public.academy_memberships
  where academy_id = pg_temp.fixture('academy_a') and profile_id = pg_temp.fixture('admin_a') and role = 'admin';
with links as (
  insert into public.guardian_swimmers(academy_id,parent_membership_id,swimmer_id,relationship,verified_at,verified_by_membership_id,history_visible_from)
  values (pg_temp.fixture('academy_a'),pg_temp.fixture('parent_member_a'),pg_temp.fixture('swimmer_a'),'parent',clock_timestamp(),pg_temp.fixture('admin_member_a'),current_date - 90),
         (pg_temp.fixture('academy_a'),pg_temp.fixture('parent_member_a2'),pg_temp.fixture('swimmer_a'),'parent',clock_timestamp(),pg_temp.fixture('admin_member_a'),current_date - 90),
         (pg_temp.fixture('academy_a'),pg_temp.fixture('parent_member_c'),pg_temp.fixture('swimmer_c'),'parent',clock_timestamp(),pg_temp.fixture('admin_member_a'),current_date - 90)
  returning id,parent_membership_id)
insert into fixture_ids(name,id) select case parent_membership_id when pg_temp.fixture('parent_member_a') then 'link_a'
  when pg_temp.fixture('parent_member_a2') then 'link_a2' else 'link_c' end,id from links;
insert into fixture_ids(name,id) values ('internal_note',public.academy_save_note(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'Note interne'));

set local role authenticated;

-- Coach publishes items for child A; child C gets one published item too.
select pg_temp.act('coach_a');
insert into fixture_ids(name,id) values
  ('time_published',public.academy_record_swim_result(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'NL-50',25,3600,current_date - 10,'training',null)),
  ('time_internal',public.academy_record_swim_result(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'NL-50',25,3500,current_date - 3,'training',null)),
  ('time_c',public.academy_record_swim_result(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_c'),'DOS-50',25,4500,current_date - 3,'training',null)),
  ('coach_note',public.academy_save_note(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'Bonne coulée')),
  ('note_c',public.academy_save_note(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_c'),'Note pour C')),
  ('skill_done',public.academy_set_swimmer_skill(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'ventral_float',null,'achieved',current_date - 5)),
  ('skill_wip',public.academy_set_swimmer_skill(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'flutter_kick',null,'working_on',null));
select public.academy_publish_swim_result(pg_temp.fixture('academy_a'),pg_temp.fixture('time_published'),pg_temp.result_version('time_published'),true);
select public.academy_publish_swim_result(pg_temp.fixture('academy_a'),pg_temp.fixture('time_c'),pg_temp.result_version('time_c'),true);
select public.academy_coach_publish_note(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_note'),1);
select public.academy_coach_publish_note(pg_temp.fixture('academy_a'),pg_temp.fixture('note_c'),1);

-- Parent A: published items for their own verified child only
select pg_temp.act('parent_a');
select results_eq($$select id from public.swim_results$$,$$values (pg_temp.fixture('time_published'))$$,'Parent A reads only the published time of their own child');
select results_eq($$select time_hundredths from public.academy_best_times(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'))$$,
  $$values (3600)$$,'Best time ignores the faster unpublished time');
select results_eq($$select skill_code from public.swimmer_skills$$,$$values ('ventral_float'::text)$$,'Parent A reads only the achieved skill');
select results_eq($$select id from public.swimmer_notes$$,$$values (pg_temp.fixture('coach_note'))$$,'Parent A reads only the published coach note of their own child');
select is_empty($$select * from public.academy_best_times(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_c'))$$,'Parent A gets nothing for another family''s child');

-- Alert thresholds
select results_eq($$select consecutive_absences,minimum_rate from public.academy_parent_alert_settings(pg_temp.fixture('academy_a'))$$,
  $$values (2,60)$$,'Defaults apply before the Admin saves thresholds');
select throws_ok(format('select * from public.academy_parent_alert_settings(%L)',pg_temp.fixture('academy_b')),'42501',null,'Another academy is refused');
select pg_temp.act('admin_a');
select public.academy_save_attendance_alert_settings(pg_temp.fixture('academy_a'),null,3,50);
select pg_temp.act('parent_a');
select results_eq($$select consecutive_absences,minimum_rate from public.academy_parent_alert_settings(pg_temp.fixture('academy_a'))$$,
  $$values (3,50)$$,'A verified parent reads the saved thresholds');
select pg_temp.act('coach_a');
select throws_ok(format('select * from public.academy_parent_alert_settings(%L)',pg_temp.fixture('academy_a')),'42501',null,'A coach is refused');
select pg_temp.act('parent_unverified');
select throws_ok(format('select * from public.academy_parent_alert_settings(%L)',pg_temp.fixture('academy_a')),'42501',null,'A parent without a verified child is refused');

-- Read marks
select pg_temp.act('parent_a');
select is(public.academy_mark_notifications_read(pg_temp.fixture('academy_a'),array['note:' || pg_temp.fixture('coach_note'),'absence:x1:streak:y1']),2,
  'A parent marks two items read');
select is(public.academy_mark_notifications_read(pg_temp.fixture('academy_a'),array['note:' || pg_temp.fixture('coach_note')]),0,'Marking again is harmless');
select is((select count(*) from public.parent_notification_reads),2::bigint,'Parent A reads their own read marks');
select throws_ok(format('select public.academy_mark_notifications_read(%L,array[%L])',pg_temp.fixture('academy_a'),'payment:123'),'23514',null,'An unknown kind is rejected');
select throws_ok(format('select public.academy_mark_notifications_read(%L,array[%L])',pg_temp.fixture('academy_a'),'note:<script>'),'23514',null,'A malformed key is rejected');
select throws_ok(format('select public.academy_mark_notifications_read(%L,array(select %L || g from generate_series(1,201) g))',pg_temp.fixture('academy_a'),'note:k'),
  '23514',null,'More than 200 keys are rejected');
select throws_ok(format('select public.academy_mark_notifications_read(%L,array[%L])',pg_temp.fixture('academy_b'),'note:abc'),'42501',null,'Another academy is refused');
select pg_temp.act('parent_a2');
select is_empty($$select * from public.parent_notification_reads$$,'The second guardian of the same child has their own read state');
select pg_temp.act('parent_c');
select is_empty($$select * from public.parent_notification_reads$$,'Another family sees no read marks');
select results_eq($$select id from public.swimmer_notes$$,$$values (pg_temp.fixture('note_c'))$$,'Another family reads only their own child''s published note');
select results_eq($$select id from public.swim_results$$,$$values (pg_temp.fixture('time_c'))$$,'Another family reads only their own child''s published time');
select pg_temp.act('coach_a');
select throws_ok(format('select public.academy_mark_notifications_read(%L,array[%L])',pg_temp.fixture('academy_a'),'note:abc'),'42501',null,'A coach cannot write parent read marks');
select is_empty($$select * from public.parent_notification_reads$$,'A coach cannot read parent read marks');
reset role;
set local role anon;
select throws_ok(format('select public.academy_mark_notifications_read(%L,array[%L])',pg_temp.fixture('academy_a'),'note:abc'),'42501',null,'Anonymous callers are refused');
reset role;
select throws_ok(format($$insert into public.parent_notification_reads(academy_id,parent_membership_id,item_key) values (%L,%L,%L)$$,
  pg_temp.fixture('academy_a'),pg_temp.fixture('parent_member_a'),'bad key'),'23514',null,'The table itself rejects malformed keys');
set local role authenticated;

-- A revoked guardian link hides everything again
select pg_temp.act('admin_a');
select public.academy_revoke_guardian(pg_temp.fixture('academy_a'),pg_temp.fixture('link_a'));
select pg_temp.act('parent_a');
select is_empty($$select * from public.swim_results$$,'After revocation: no times');
select is_empty($$select * from public.swimmer_notes$$,'After revocation: no notes');
select is_empty($$select * from public.swimmer_skills$$,'After revocation: no skills');
select throws_ok(format('select public.academy_mark_notifications_read(%L,array[%L])',pg_temp.fixture('academy_a'),'note:abc'),'42501',null,
  'After revocation the parent can no longer write read marks');
select pg_temp.act('parent_a2');
select results_eq($$select id from public.swimmer_notes$$,$$values (pg_temp.fixture('coach_note'))$$,'The other guardian keeps access');

select * from finish();
rollback;
