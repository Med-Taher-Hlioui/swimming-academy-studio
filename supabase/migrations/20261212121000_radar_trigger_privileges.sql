-- Phase 7 fix: the append-only trigger function was created with PostgreSQL's default
-- EXECUTE grant to PUBLIC. Trigger functions run without caller privileges, so no role needs it.
revoke all on function private.attendance_history_append_only() from public, anon, authenticated, service_role;
