-- Phase 9 Coach workspace. Run only against the disposable local Supabase database.
begin;
set local timezone = 'Africa/Tunis';
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions, pg_temp;
select no_plan();

create temporary table fixture_ids (name text primary key,id uuid not null default gen_random_uuid());
create temporary table fixture_tokens (name text primary key,token text not null);
grant select,insert on fixture_ids,fixture_tokens to authenticated,anon;
grant usage on schema extensions to authenticated,anon;
create function pg_temp.fixture(p_name text) returns uuid language sql stable
as $$ select id from pg_temp.fixture_ids where name = p_name $$;
create function pg_temp.token(p_name text) returns text language sql stable
as $$ select token from pg_temp.fixture_tokens where name = p_name $$;
create function pg_temp.act(p_name text) returns text language sql
as $$ select set_config('request.jwt.claims',jsonb_build_object('sub',pg_temp.fixture(p_name),'role','authenticated')::text,true) $$;
create function pg_temp.session_version(p_name text) returns bigint language sql stable
as $$ select row_version from public.sessions where id = pg_temp.fixture(p_name) $$;
create function pg_temp.attendance_version(p_session text,p_swimmer text) returns bigint language sql stable
as $$ select attendance_version from public.session_roster where session_id = pg_temp.fixture(p_session) and swimmer_id = pg_temp.fixture(p_swimmer) $$;
grant execute on function pg_temp.fixture(text),pg_temp.token(text),pg_temp.act(text),pg_temp.session_version(text),
  pg_temp.attendance_version(text,text) to authenticated,anon;

-- Fixtures
insert into fixture_ids(name) values ('admin_a'),('admin_b'),('coach_a'),('coach_b'),('coach_ended'),('coach_future'),('coach_new'),('parent_a');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,raw_app_meta_data,raw_user_meta_data)
  select id,name || '@academy.invalid',clock_timestamp(),false,'{}','{}' from fixture_ids;
insert into public.profiles(id,display_name) select id,'Synthetic ' || name from fixture_ids;
insert into fixture_ids(name,id) values
  ('academy_a',public.academy_bootstrap('synthetic-coach-a','Synthetic Coach Academy A',pg_temp.fixture('admin_a'),'Synthetic Admin A')),
  ('academy_b',public.academy_bootstrap('synthetic-coach-b','Synthetic Coach Academy B',pg_temp.fixture('admin_b'),'Synthetic Admin B'));
select pg_temp.act('admin_a');
insert into fixture_ids(name,id) values
  ('coach_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_a'),'coach',true)),
  ('coach_member_b',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_b'),'coach',true)),
  ('coach_member_ended',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_ended'),'coach',true)),
  ('coach_member_future',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('coach_future'),'coach',true)),
  ('parent_member_a',public.academy_set_membership(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_a'),'parent',true)),
  ('swimmer_a',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Swimmer A','beginner')),
  ('swimmer_b',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Swimmer B','beginner')),
  ('swimmer_ended',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Swimmer Ended','beginner')),
  ('swimmer_future',public.academy_save_swimmer(pg_temp.fixture('academy_a'),'Synthetic Swimmer Future','beginner')),
  ('group_a',public.academy_save_group(pg_temp.fixture('academy_a'),'Synthetic Group A','beginner',10::smallint)),
  ('group_b',public.academy_save_group(pg_temp.fixture('academy_a'),'Synthetic Group B','beginner',10::smallint)),
  ('group_ended',public.academy_save_group(pg_temp.fixture('academy_a'),'Synthetic Group Ended','beginner',10::smallint)),
  ('group_future',public.academy_save_group(pg_temp.fixture('academy_a'),'Synthetic Group Future','beginner',10::smallint));
insert into fixture_ids(name,id) values
  ('coach_record_a',public.academy_save_coach(pg_temp.fixture('academy_a'),'Synthetic Coach A',p_membership => pg_temp.fixture('coach_member_a'))),
  ('coach_record_b',public.academy_save_coach(pg_temp.fixture('academy_a'),'Synthetic Coach B',p_membership => pg_temp.fixture('coach_member_b'))),
  ('coach_record_ended',public.academy_save_coach(pg_temp.fixture('academy_a'),'Synthetic Coach Ended',p_membership => pg_temp.fixture('coach_member_ended'))),
  ('coach_record_future',public.academy_save_coach(pg_temp.fixture('academy_a'),'Synthetic Coach Future',p_membership => pg_temp.fixture('coach_member_future'))),
  ('coach_record_new',public.academy_save_coach(pg_temp.fixture('academy_a'),'Synthetic Coach New'));
select public.academy_assign_coach(pg_temp.fixture('academy_a'),pg_temp.fixture('group_a'),pg_temp.fixture('coach_record_a'),current_date - 30,null,true);
select public.academy_assign_coach(pg_temp.fixture('academy_a'),pg_temp.fixture('group_b'),pg_temp.fixture('coach_record_b'),current_date - 30,null,true);
-- Ended yesterday (the end date is excluded) and starting tomorrow.
select public.academy_assign_coach(pg_temp.fixture('academy_a'),pg_temp.fixture('group_ended'),pg_temp.fixture('coach_record_ended'),current_date - 30,current_date,true);
select public.academy_assign_coach(pg_temp.fixture('academy_a'),pg_temp.fixture('group_future'),pg_temp.fixture('coach_record_future'),current_date + 1,null,true);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),pg_temp.fixture('group_a'),current_date - 30);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_b'),pg_temp.fixture('group_b'),current_date - 30);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_ended'),pg_temp.fixture('group_ended'),current_date - 30);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_future'),pg_temp.fixture('group_future'),current_date - 30);
insert into fixture_ids(name,id) values
  ('session_today',public.academy_create_session(pg_temp.fixture('academy_a'),pg_temp.fixture('group_a'),current_date)),
  ('session_tomorrow',public.academy_create_session(pg_temp.fixture('academy_a'),pg_temp.fixture('group_a'),current_date + 1)),
  ('session_b',public.academy_create_session(pg_temp.fixture('academy_a'),pg_temp.fixture('group_b'),current_date));
insert into fixture_ids(name,id) select 'admin_member_a',id from public.academy_memberships
  where academy_id = pg_temp.fixture('academy_a') and profile_id = pg_temp.fixture('admin_a') and role = 'admin';
insert into public.guardian_swimmers(academy_id,parent_membership_id,swimmer_id,relationship,verified_at,verified_by_membership_id,history_visible_from)
values(pg_temp.fixture('academy_a'),pg_temp.fixture('parent_member_a'),pg_temp.fixture('swimmer_a'),'parent',
  clock_timestamp(),pg_temp.fixture('admin_member_a'),current_date - 60);
insert into fixture_ids(name,id) values ('admin_note',public.academy_save_note(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'Note de l''administration'));
insert into fixture_tokens(name,token) select 'parent_token',token from public.academy_issue_invitation(pg_temp.fixture('academy_a'),
  'coach_new@academy.invalid','parent',pg_temp.fixture('swimmer_a'),'parent',current_date,true);
select pg_temp.act('admin_b');
insert into fixture_ids(name,id) values
  ('foreign_group',public.academy_save_group(pg_temp.fixture('academy_b'),'Synthetic Foreign','beginner',10::smallint)),
  ('foreign_swimmer',public.academy_save_swimmer(pg_temp.fixture('academy_b'),'Synthetic Foreign Swimmer','beginner')),
  ('foreign_coach',public.academy_save_coach(pg_temp.fixture('academy_b'),'Synthetic Foreign Coach'));
select public.academy_assign_coach(pg_temp.fixture('academy_b'),pg_temp.fixture('foreign_group'),pg_temp.fixture('foreign_coach'),current_date - 30,null,true);
select public.academy_transfer_swimmer(pg_temp.fixture('academy_b'),pg_temp.fixture('foreign_swimmer'),pg_temp.fixture('foreign_group'),current_date - 30);
insert into fixture_ids(name,id) values ('foreign_session',public.academy_create_session(pg_temp.fixture('academy_b'),pg_temp.fixture('foreign_group'),current_date));

set local role authenticated;

-- Date-effective visibility
select pg_temp.act('coach_a');
select results_eq($$select id from public.swimmers order by display_name$$,$$values (pg_temp.fixture('swimmer_a'))$$,'Coach sees only the swimmer in the group assigned today');
select pg_temp.act('coach_ended');
select is_empty($$select * from public.swimmers$$,'An assignment that ended yesterday shows no swimmer');
select is_empty($$select * from public.group_swimmers$$,'An ended assignment shows no group roster');
select pg_temp.act('coach_future');
select is_empty($$select * from public.swimmers$$,'An assignment starting tomorrow shows no swimmer yet');
select pg_temp.act('coach_b');
select results_eq($$select id from public.swimmers$$,$$values (pg_temp.fixture('swimmer_b'))$$,'Another coach sees only their own group');
select is_empty(format('select * from public.sessions where id = %L',pg_temp.fixture('session_today')),'Another coach cannot read my session');

-- Session open and close
select pg_temp.act('coach_b');
select throws_ok(format('select public.academy_coach_session_status(%L,%L,%L,1)',pg_temp.fixture('academy_a'),pg_temp.fixture('session_today'),'open'),
  '42501',null,'A coach cannot open another coach''s session');
select pg_temp.act('coach_a');
select throws_ok(format('select public.academy_mark_attendance(%L,%L,%L,%L,%s,gen_random_uuid())',pg_temp.fixture('academy_a'),pg_temp.fixture('session_today'),
  pg_temp.fixture('swimmer_a'),'present',pg_temp.attendance_version('session_today','swimmer_a')),'42501',null,'Attendance needs an open session');
select throws_ok(format('select public.academy_coach_session_status(%L,%L,%L,1)',pg_temp.fixture('academy_a'),pg_temp.fixture('session_tomorrow'),'open'),
  '23514',null,'A coach cannot open tomorrow''s session');
select throws_ok(format('select public.academy_coach_session_status(%L,%L,%L,1)',pg_temp.fixture('academy_a'),pg_temp.fixture('session_today'),'closed'),
  '23514',null,'A scheduled session cannot be closed directly');
select throws_ok(format('select public.academy_coach_session_status(%L,%L,%L,7)',pg_temp.fixture('academy_a'),pg_temp.fixture('session_today'),'open'),
  '40001',null,'A stale session version is refused');
select lives_ok(format('select public.academy_coach_session_status(%L,%L,%L,1)',pg_temp.fixture('academy_a'),pg_temp.fixture('session_today'),'open'),
  'A coach opens their own session today');
select is((select status from public.sessions where id = pg_temp.fixture('session_today')),'open','The session is open');
select lives_ok(format('select public.academy_mark_attendance(%L,%L,%L,%L,%s,gen_random_uuid())',pg_temp.fixture('academy_a'),pg_temp.fixture('session_today'),
  pg_temp.fixture('swimmer_a'),'present',pg_temp.attendance_version('session_today','swimmer_a')),'The coach marks attendance once the session is open');
select throws_ok(format('select public.academy_coach_session_status(%L,%L,%L,1)',pg_temp.fixture('academy_a'),pg_temp.fixture('foreign_session'),'open'),
  '42501',null,'A session of another academy is refused');
select lives_ok(format('select public.academy_coach_session_status(%L,%L,%L,%s)',pg_temp.fixture('academy_a'),pg_temp.fixture('session_today'),'closed',
  pg_temp.session_version('session_today')),'The coach closes the session');
select is((select status from public.sessions where id = pg_temp.fixture('session_today')),'closed','The session is closed');

-- Note publication
select pg_temp.act('coach_a');
insert into fixture_ids(name,id) values ('coach_note',public.academy_save_note(pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'Bon travail sur la coulée'));
select pg_temp.act('parent_a');
select is_empty(format('select * from public.swimmer_notes where id = %L',pg_temp.fixture('coach_note')),'A family does not see an internal note');
select pg_temp.act('coach_b');
select throws_ok(format('select public.academy_coach_publish_note(%L,%L,1)',pg_temp.fixture('academy_a'),pg_temp.fixture('coach_note')),
  '42501',null,'Another coach cannot publish my note');
select pg_temp.act('coach_a');
select throws_ok(format('select public.academy_coach_publish_note(%L,%L,1)',pg_temp.fixture('academy_a'),pg_temp.fixture('admin_note')),
  '42501',null,'A coach cannot publish a note written by someone else');
select throws_ok(format('select public.academy_publish_note(%L,%L,1)',pg_temp.fixture('academy_a'),pg_temp.fixture('coach_note')),
  '42501',null,'The Admin publish function stays Admin-only');
select throws_ok(format('select public.academy_coach_publish_note(%L,%L,9)',pg_temp.fixture('academy_a'),pg_temp.fixture('coach_note')),
  '40001',null,'A stale note version is refused');
select lives_ok(format('select public.academy_coach_publish_note(%L,%L,1)',pg_temp.fixture('academy_a'),pg_temp.fixture('coach_note')),
  'The authoring coach publishes their note');
select results_eq(format('select visibility,published_by_membership_id from public.swimmer_notes where id = %L',pg_temp.fixture('coach_note')),
  format('values (%L::text,%L::uuid)','parent_visible',pg_temp.fixture('coach_member_a')),'The note is published by the coach membership');
select pg_temp.act('parent_a');
select results_eq(format('select body from public.swimmer_notes where id = %L',pg_temp.fixture('coach_note')),$$values ('Bon travail sur la coulée'::text)$$,
  'The family sees the published note');
select pg_temp.act('coach_a');
select lives_ok(format('select public.academy_save_note(%L,%L,%L,null,%L,%s)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_a'),'Texte modifié',
  pg_temp.fixture('coach_note'),(select row_version from public.swimmer_notes where id = pg_temp.fixture('coach_note'))),'The coach edits the published note');
select is((select visibility from public.swimmer_notes where id = pg_temp.fixture('coach_note')),'internal','Editing a published note makes it internal again');
select throws_ok(format('select public.academy_save_note(%L,%L,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('swimmer_b'),'Hors groupe'),
  '42501',null,'A coach cannot write a note for another group''s swimmer');
reset role;
select throws_ok(format($$update public.swimmer_notes set visibility = 'parent_visible',published_at = now(),published_by_membership_id = %L where id = %L$$,
  pg_temp.fixture('coach_member_b'),pg_temp.fixture('coach_note')),'42501',null,'The trigger refuses a publisher who is not the authoring coach');
set local role authenticated;

-- Coach invitations
select pg_temp.act('coach_a');
select throws_ok(format('select * from public.academy_issue_coach_invitation(%L,%L,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('coach_record_new'),
  'coach_new@academy.invalid'),'42501',null,'A coach cannot issue invitations');
select pg_temp.act('admin_a');
select throws_ok(format('select * from public.academy_issue_coach_invitation(%L,%L,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('coach_record_a'),
  'other@academy.invalid'),'23514',null,'A coach card already linked to an account cannot be invited');
select throws_ok(format('select * from public.academy_issue_coach_invitation(%L,%L,%L)',pg_temp.fixture('academy_a'),pg_temp.fixture('coach_record_new'),
  'not-an-email'),'23514',null,'A valid e-mail is required');
insert into fixture_tokens(name,token) select 'coach_token',token from public.academy_issue_coach_invitation(pg_temp.fixture('academy_a'),
  pg_temp.fixture('coach_record_new'),'Coach_New@academy.invalid');
select is((select count(*) from public.academy_list_invitations(pg_temp.fixture('academy_a')) where role = 'coach' and status = 'pending'),1::bigint,
  'The coach invitation is pending');
select pg_temp.act('coach_new');
select throws_ok(format('select public.academy_accept_parent_invitation(%L)',pg_temp.token('coach_token')),'42501',null,'A coach token is refused on the Parent route');
select throws_ok(format('select public.academy_accept_coach_invitation(%L)',pg_temp.token('parent_token')),'42501',null,'A Parent token is refused on the Coach route');
select pg_temp.act('coach_b');
select throws_ok(format('select public.academy_accept_coach_invitation(%L)',pg_temp.token('coach_token')),'42501',null,'Another account cannot accept the invitation');
select pg_temp.act('coach_new');
select is(public.academy_accept_coach_invitation(pg_temp.token('coach_token')),pg_temp.fixture('academy_a'),'The invited coach accepts and gets the academy');
select results_eq($$select display_name from public.coaches where membership_id is not null$$,$$values ('Synthetic Coach New'::varchar)$$,
  'Accepting links the account to the coach card');
select throws_ok(format('select public.academy_accept_coach_invitation(%L)',pg_temp.token('coach_token')),'42501',null,'A token works only once');
reset role;
select is((select count(*) from public.academy_memberships where profile_id = pg_temp.fixture('coach_new') and role = 'coach' and status = 'active'),1::bigint,
  'The invited account has one active coach membership');

select * from finish();
rollback;
