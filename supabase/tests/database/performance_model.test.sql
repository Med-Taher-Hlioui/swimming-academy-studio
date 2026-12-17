-- Phase 8 performance model. Run only against the disposable local Supabase database.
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

-- Reference data
select is((select count(*) from public.swim_events),22::bigint,'22 individual events (NL, DOS, BR, PAP, 4N)');
select is((select count(*) from public.swim_base_times),70::bigint,'Base times for 35 event-pool pairs, men and women');
select is((select count(*) from public.swim_base_times where event_code like '%-25'),0::bigint,'25 m events have no base time');
select is((select base_hundredths from public.swim_base_times where event_code = 'NL-50' and pool_length = 50 and sex = 'F'),2361,'LCM women 50 m freestyle base time is 23.61 s');
select is((select count(*) from public.skill_catalogue),18::bigint,'Six skills per level');

-- Fixtures
insert into fixture_ids(name) values ('admin_a'),('admin_b'),('coach_a'),('coach_b'),('parent_a'),('parent_b');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,raw_app_meta_data,raw_user_meta_data)
  select id,name || '@academy.invalid',clock_timestamp(),false,'{}','{}' from fixture_ids;
insert into public.profiles(id,display_name) select id,'Synthetic ' || name from fixture_ids;
insert into fixture_ids(name,id) values
  ('academy_a',public.academy_bootstrap('synthetic-perf-a','Synthetic Performance A',pg_temp.fixture('admin_a'),'Synthetic Admin A')),
  ('academy_b',public.academy_bootstrap('synthetic-perf-b','Synthetic Performance B',pg_temp.fixture('admin_b'),'Synthetic Admin B'));
select pg_temp.act('admin_a');
insert into fixture_ids(name,id) values
  ('coach_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_a'),'coach',true)),
  ('coach_member_b',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_b'),'coach',true)),
  ('parent_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_a'),'parent',true)),
  ('parent_member_b',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_b'),'parent',true)),
  ('swimmer_a',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Swimmer A','beginner')),
  ('swimmer_other',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Swimmer Other','beginner')),
  ('group_a',public.academy_save_group(pg_temp.fixture('academy_a'),'Synthetic Group A','beginner',10::smallint)),
  ('group_b',public.academy_save_group(pg_temp.fixture('academy_a'),'Synthetic Group B','beginner',10::smallint));
insert into fixture_ids(name,id) values
  ('coach_record_a',public.academy_save_coach(pg_temp.fixture('academy_a'),'Synthetic Coach A',p_membership => pg_temp.fixture('coach_member_a'))),
  ('coach_record_b',public.academy_save_coach(pg_temp.fixture('academy_a'),'Synthetic Coach B',p_membership => pg_temp.fixture('coach_member_b')));
select public.academy_assign_coach(pg_temp.fixture('academy_a'),pg_temp.fixture('group_a'),pg_temp.fixture('coach_record_a'),current_date - 30,null,true);
select public.academy_assign_coach(pg_temp.fixture('academy_a'),pg_temp.fixture('group_b'),pg_temp.fixture('coach_record_b'),current_date - 30,null,true);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),pg_temp.fixture('group_a'),current_date - 30);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_other'),pg_temp.fixture('group_b'),current_date - 30);
insert into fixture_ids(name,id) select 'admin_member_a',id from public.academy_memberships
  where academy_id = pg_temp.fixture('academy_a') and profile_id = pg_temp.fixture('admin_a') and role = 'admin';
insert into public.guardian_swimmers(academy_id,parent_membership_id,swimmer_id,relationship,verified_at,verified_by_membership_id,history_visible_from)
values(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_member_a'),pg_temp.fixture('swimmer_a'),'parent',
  clock_timestamp(),pg_temp.fixture('admin_member_a'),current_date - 60);
select pg_temp.act('admin_b');
insert into fixture_ids(name,id) values ('foreign_swimmer',public.academy_save_swimmer(pg_temp.fixture('academy_b'),'Synthetic Foreign','beginner'));

set local role authenticated;

-- Coach writes for own swimmers only
select pg_temp.act('coach_a');
insert into fixture_ids(name,id) values
  ('slow',public.academy_record_swim_result(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'NL-50',25,3200,current_date - 5,'training',null)),
  ('fast',public.academy_record_swim_result(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'NL-50',25,3000,current_date - 3,'competition','Meeting synthétique')),
  ('faster_deleted',public.academy_record_swim_result(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'NL-50',25,2900,current_date - 2,'time_trial',null)),
  ('back',public.academy_record_swim_result(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'DOS-50',25,4000,current_date - 2,'time_trial',null));
select is((select count(*) from public.swim_result_history where result_id = pg_temp.fixture('fast') and action = 'created'),1::bigint,'Recording a time writes a history row');
select throws_ok(format('select public.academy_record_swim_result(%L,%L,%L,25,3000,current_date - 1,%L,null)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('swimmer_other'),'NL-50','training'),'42501',null,'Coach cannot write a time for another group''s swimmer');
select is_empty($$select * from public.swim_results where swimmer_id = pg_temp.fixture('swimmer_other')$$,'Coach reads no results of another group''s swimmer');
select throws_ok(format('select public.academy_record_swim_result(%L,%L,%L,50,6000,current_date - 1,%L,null)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('swimmer_a'),'4N-100','training'),'23514',null,'100 m medley is rejected in a 50 m pool');
select throws_ok(format('select public.academy_record_swim_result(%L,%L,%L,25,3000,current_date + 1,%L,null)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('swimmer_a'),'NL-50','training'),'23514',null,'A future date is rejected');
select throws_ok(format('select public.academy_record_swim_result(%L,%L,%L,25,0,current_date,%L,null)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('swimmer_a'),'NL-50','training'),'23514',null,'A zero time is rejected');
select throws_ok(format('select public.academy_record_swim_result(%L,%L,%L,25,3000,current_date,%L,null)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('swimmer_a'),'NL-75','training'),'23503',null,'An unknown event is rejected');
select throws_ok(format('select public.academy_record_swim_result(%L,%L,%L,25,3000,current_date,%L,%L)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('swimmer_a'),'NL-50','training','Meeting'),'23514',null,'Only competition times carry a competition name');

-- Corrections and deletions keep history
select lives_ok(format('select public.academy_correct_swim_result(%L,%L,%s,%L,25,3210,current_date - 5,%L,null,%L)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('slow'),pg_temp.result_version('slow'),'NL-50','training','Chrono relu'),'Coach corrects a time');
select results_eq($$select action,(previous->>'time_hundredths')::int,(current->>'time_hundredths')::int from public.swim_result_history
  where result_id = pg_temp.fixture('slow') order by created_at,id$$,$$values ('created'::text,null::int,3200),('corrected',3200,3210)$$,
  'A correction keeps the previous and new values');
select throws_ok(format('select public.academy_correct_swim_result(%L,%L,1,%L,25,3300,current_date - 5,%L,null,null)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('slow'),'NL-50','training'),'40001',null,'A stale correction is rejected');
select lives_ok(format('select public.academy_delete_swim_result(%L,%L,%s,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('faster_deleted'),
  pg_temp.result_version('faster_deleted'),'Erreur de couloir'),'Coach deletes a time with a reason');
select throws_ok(format('select public.academy_delete_swim_result(%L,%L,%s,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('back'),
  pg_temp.result_version('back'),'  '),'23514',null,'Deleting needs a reason');

-- Best times ignore deleted results; points need a competition sex
select results_eq($$select event_code,pool_length::int,time_hundredths,context,points from public.academy_best_times(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'))$$,
  $$values ('NL-50'::text,25,3000,'competition'::text,null::int),('DOS-50',25,4000,'time_trial',null)$$,'Best times per event and pool, deleted times ignored, no points without sex');
select throws_ok(format('select public.academy_save_competition_sex(%L,%L,null,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'F'),
  '42501',null,'Coach cannot set competition sex');
select pg_temp.act('admin_a');
select lives_ok(format('select public.academy_save_competition_sex(%L,%L,null,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'F'),'Admin sets competition sex');
select results_eq($$select event_code,points from public.academy_best_times(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'))$$,
  $$values ('NL-50'::text,440),('DOS-50',250)$$,'Points = floor(1000 x (base / time)^3) with the women''s 25 m table');
select is(private.swim_points(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'NL-50',50,current_date,3000),487,'Known example: 23.61 s base, 30.00 s swim = 487 points');

-- Publication and Parent visibility
select pg_temp.act('coach_a');
select lives_ok(format('select public.academy_publish_swim_result(%L,%L,%s,true)',pg_temp.fixture('academy_a'),pg_temp.fixture('fast'),
  pg_temp.result_version('fast')),'Coach publishes own swimmer''s time');
select pg_temp.act('parent_a');
select results_eq($$select id from public.swim_results where swimmer_id = pg_temp.fixture('swimmer_a')$$,$$values (pg_temp.fixture('fast'))$$,
  'Parent reads only the published time of their own child');
select results_eq($$select event_code,time_hundredths,points from public.academy_best_times(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'))$$,
  $$values ('NL-50'::text,3000,440)$$,'Parent best times come from published times only');
select is_empty($$select * from public.swim_result_history$$,'Parent cannot read result history');
select throws_ok(format('select public.academy_record_swim_result(%L,%L,%L,25,3000,current_date,%L,null)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('swimmer_a'),'NL-50','training'),'42501',null,'Parent cannot record a time');
select pg_temp.act('parent_b');
select is_empty($$select * from public.swim_results$$,'Another family reads no times');
select is_empty($$select * from public.academy_best_times(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'))$$,'Another family gets no best times');
select is(private.swim_points(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'NL-50',50,current_date,3000),null::int,'Another family gets no points');

-- Skills
select pg_temp.act('coach_a');
insert into fixture_ids(name,id) values ('skill',public.academy_set_swimmer_skill(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'flip_turn',null,'working_on',null));
select throws_ok(format('select public.academy_set_swimmer_skill(%L,%L,%L,1,%L,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'flip_turn','achieved'),'23514',null,'An achieved skill needs a date');
select throws_ok(format('select public.academy_set_swimmer_skill(%L,%L,%L,null,%L,null)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_other'),
  'flip_turn','working_on'),'42501',null,'Coach cannot set skills for another group''s swimmer');
select pg_temp.act('parent_a');
select is_empty($$select * from public.swimmer_skills$$,'Parent does not see skills in progress');
select pg_temp.act('coach_a');
select lives_ok(format('select public.academy_set_swimmer_skill(%L,%L,%L,1,%L,current_date - 1)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  'flip_turn','achieved'),'Coach marks the skill as achieved');
select results_eq($$select previous_status,new_status from public.swimmer_skill_history where skill_row_id = pg_temp.fixture('skill') order by created_at,id$$,
  $$values (null::text,'working_on'::text),('working_on','achieved')$$,'Each skill change appends history');
select pg_temp.act('parent_a');
select results_eq($$select skill_code,status from public.swimmer_skills$$,$$values ('flip_turn'::text,'achieved'::text)$$,'Parent sees achieved skills of their child');
select is_empty($$select * from public.swimmer_skill_history$$,'Parent cannot read skill history');

-- Season categories
select pg_temp.act('coach_a');
select throws_ok(format('select public.academy_set_season_category(%L,%L,%L,null,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  '2026-2027','BENJAMINS'),'42501',null,'Coach cannot set a season category');
select pg_temp.act('admin_a');
select lives_ok(format('select public.academy_set_season_category(%L,%L,%L,null,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  '2026-2027','BENJAMINS'),'Admin confirms a season category');
select throws_ok(format('select public.academy_set_season_category(%L,%L,%L,null,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),
  '2026-2028','BENJAMINS'),'23514',null,'A season spans two consecutive years');
select pg_temp.act('coach_a');
select results_eq($$select category from public.swimmer_season_categories$$,$$values ('BENJAMINS'::text)$$,'Coach reads own swimmer''s category');
select pg_temp.act('parent_a');
select results_eq($$select category from public.swimmer_season_categories$$,$$values ('BENJAMINS'::text)$$,'Parent reads own child''s category');

-- Cross-academy
select pg_temp.act('admin_b');
select is_empty($$select * from public.swim_results$$,'Another academy reads no times');
select is_empty($$select * from public.swimmer_skills$$,'Another academy reads no skills');
select is_empty($$select * from public.swimmer_season_categories$$,'Another academy reads no categories');
select throws_ok(format('select public.academy_record_swim_result(%L,%L,%L,25,3000,current_date,%L,null)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('swimmer_a'),'NL-50','training'),'42501',null,'Another academy Admin cannot record a time');
select pg_temp.act('admin_a');
select throws_ok(format('select public.academy_record_swim_result(%L,%L,%L,25,3000,current_date,%L,null)',pg_temp.fixture('academy_a'),
  pg_temp.fixture('foreign_swimmer'),'NL-50','training'),'23503',null,'A swimmer from another academy is rejected');
select is((select count(*) from public.swim_results),4::bigint,'Admin reads every time of the academy, deleted included');
reset role;
set local role anon;
select throws_ok(format('select * from public.academy_best_times(%L,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a')),
  '42501',null,'Anonymous callers cannot read best times');
select throws_ok($$select * from public.swim_events$$,'42501',null,'Anonymous callers cannot read reference data');

-- History is append-only
reset role;
select throws_ok($$update public.swim_result_history set reason = 'changed'$$,'42501',null,'Result history cannot be updated');
select throws_ok($$delete from public.swimmer_skill_history$$,'42501',null,'Skill history cannot be deleted');

select * from finish();
rollback;
