"""Concurrency/rollback probe for a disposable local Supabase DB. No workbook is read."""
from concurrent.futures import ThreadPoolExecutor
import os
import re
import subprocess
import sys
import time

ACTOR = "11111111-1111-4111-8111-111111111111"
SOURCE = "22222222-2222-4222-8222-222222222222"
ROLLBACK_SOURCE = "33333333-3333-4333-8333-333333333333"
SESSION = f"""set local role authenticated;
set local request.jwt.claims = '{{"sub":"{ACTOR}","role":"authenticated"}}';
"""


def run(container):
    if not re.fullmatch(r"supabase_db_shark-p2-[a-f0-9]{10}", container):
        raise ValueError("disposable local container name required")
    env = {k: v for k, v in os.environ.items() if k.upper() not in
           {"DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"}}
    endpoint = subprocess.check_output(["docker", "context", "inspect", "--format",
                                       "{{.Endpoints.docker.Host}}"], env=env, text=True).strip()
    if not endpoint.startswith(("npipe://", "unix://")):
        raise ValueError("local Docker socket required")

    def sql(statement, app="shark_p2_check", *, succeeds=True):
        args = ["docker", "exec", "-e", "PGAPPNAME=" + app, "-i", container, "psql",
                "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"]
        result = subprocess.run(args, input=statement, env=env, capture_output=True, text=True, timeout=15)
        if succeeds != (result.returncode == 0):
            raise RuntimeError("Unexpected synthetic SQL result: " + result.stderr)
        return result.stdout.strip().splitlines()

    sql(f"""insert into auth.users(id,email,email_confirmed_at,is_anonymous,raw_app_meta_data,raw_user_meta_data)
      values ('{ACTOR}','shark-p2@example.invalid',now(),false,'{{}}','{{}}');""")
    academy, = sql(f"select public.academy_bootstrap('shark-p2','Synthetic Shark Phase 2','{ACTOR}','Synthetic Admin');")
    swimmer, batch = sql(f"""begin; {SESSION}
      select public.academy_save_swimmer('{academy}','Synthetic Swimmer','beginner');
      select public.academy_create_import_review('{academy}',repeat('a',64),'2.0',repeat('b',64),2026);
      commit;""")
    sql(f"""begin; {SESSION}
      select public.academy_approve_import_review('{academy}','{batch}',1,repeat('b',64),repeat('c',64),true);
      commit;""")

    def link(source, token):
        return f"select public.academy_link_import_source('{academy}','{batch}','{source}',repeat('{token}',64),'{swimmer}',null,null);"

    def await_wait(predicate):
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            if sql(f"select exists(select 1 from pg_stat_activity where {predicate});") == ["t"]:
                return
            time.sleep(.05)
        raise RuntimeError("Expected concurrent database state did not occur")

    with ThreadPoolExecutor(2) as pool:
        # Hold the academy row lock across independent sessions. The retry must wait, then
        # reuse the committed receipt rather than creating a duplicate.
        first = pool.submit(sql, f"begin; {SESSION} {link(SOURCE, 'd')} select pg_sleep(6); commit;", "shark_p2_first")
        await_wait("application_name='shark_p2_first' and wait_event='PgSleep'")
        second = pool.submit(sql, f"begin; {SESSION} {link(SOURCE, 'd')} commit;", "shark_p2_retry")
        await_wait("application_name='shark_p2_retry' and wait_event_type='Lock'")
        first_id, = [value for value in first.result() if value]
        second_id, = second.result()
        if first_id != second_id:
            raise RuntimeError("Replay changed the receipt")
    if sql(f"select count(*) from private.import_source_links where academy_id='{academy}';") != ["1"]:
        raise RuntimeError("Replay created a duplicate")
    print("PASS: two concurrent local SQL sessions returned one provenance receipt.")

    sql(f"begin; {SESSION} {link(ROLLBACK_SOURCE, 'e')} {link(SOURCE, 'f')} commit;", succeeds=False)
    if sql(f"""select count(*) from private.import_source_links where academy_id='{academy}';
      select count(*) from private.academy_extension_audit
      where academy_id='{academy}' and entity='import_source_links';""") != ["1","1"]:
        raise RuntimeError("Failed transaction left a source link or audit event")
    print("PASS: stale fingerprint aborted the transaction and rolled back the earlier link and audit event.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Specify a disposable local Shark Phase 2 container.")
    run(sys.argv[1])

