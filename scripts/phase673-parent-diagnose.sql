-- Phase 6.7.3 diagnostic. LOCAL disposable stack only; read-only (rolled back).
-- Runs each Parent workspace read as the synthetic parent and prints the first error.
-- PowerShell:
--   Get-Content scripts\phase673-parent-diagnose.sql | docker exec -i supabase_db_swimming-academy-studio psql -X -U postgres -d postgres
\set ON_ERROR_STOP 0
\set ON_ERROR_ROLLBACK on
\set academy '''b62955f1-4eda-4ae1-a5f9-7ec0fece2c7a'''
\set child '''fb885f7b-58a3-43de-859e-27b50a14fba7'''
select id as parent from auth.users where email = 'p673-mxk61z1r-parent@example.test' \gset
begin;
select set_config('request.jwt.claims', json_build_object('sub', :'parent', 'role', 'authenticated', 'email', 'p673-mxk61z1r-parent@example.test')::text, true);
set local role authenticated;
\echo '--- 1 memberships'
select count(*) from public.academy_memberships m join public.academies a on a.id = m.academy_id
  where m.profile_id = :'parent' and m.role = 'parent' and m.status = 'active' and a.status = 'active';
\echo '--- 2 guardian_swimmers + swimmers'
select count(*) from public.guardian_swimmers g join public.swimmers s on s.academy_id = g.academy_id and s.id = g.swimmer_id
  where g.academy_id = :academy and g.revoked_at is null;
\echo '--- 3 academy_parent_activity'
select left(public.academy_parent_activity(:academy, :child)::text, 300);
\echo '--- 4 parent subscriptions / months / documents'
select count(*) from public.academy_parent_subscriptions(:academy, :child);
select count(*) from public.academy_parent_months(:academy, :child);
select count(*) from public.academy_parent_documents(:academy, :child);
\echo '--- 5 group_swimmers + groups'
select count(*) from public.group_swimmers gs join public.groups g on g.academy_id = gs.academy_id and g.id = gs.group_id
  where gs.academy_id = :academy and gs.swimmer_id = :child and gs.cancelled_at is null;
\echo '--- 6 schedule_rules'
select count(*) from public.schedule_rules where academy_id = :academy;
\echo '--- 7 session_roster + sessions + session_coaches + attendance'
select count(*) from public.session_roster r join public.sessions s on s.academy_id = r.academy_id and s.id = r.session_id
  where r.academy_id = :academy and r.swimmer_id = :child and r.withdrawn_at is null;
select count(*) from public.session_coaches where academy_id = :academy;
select count(*) from public.attendance where academy_id = :academy and swimmer_id = :child;
rollback;
