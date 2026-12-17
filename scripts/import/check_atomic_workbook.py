"""Integration tests using synthetic records in a named disposable local Docker database."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
import re
import subprocess
import sys
import time
from uuid import uuid4

CONTAINER = sys.argv[1] if len(sys.argv) > 1 else ""
if not re.fullmatch(r"supabase_db_shark-p(?:4|54|55)-[a-f0-9]{10}", CONTAINER):
    raise SystemExit("An explicitly named disposable local Supabase container is required")


def sql(statement, actor=None, role=None, error_code=None):
    setup = ""
    if actor or role:
        setup = "set local role " + (role or "authenticated") + ";"
        setup += "select set_config('request.jwt.claims','" + json.dumps({"sub": actor, "role": role or "authenticated"}) + "',true) where false;"
        setup += "set local request.jwt.claims = '" + json.dumps({"sub": actor, "role": role or "authenticated"}) + "';"
    result = subprocess.run(["docker", "exec", "-i", CONTAINER, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-U", "postgres", "-d", "postgres"],
                            input="begin;" + setup + statement + ";commit;", text=True, capture_output=True, timeout=30)
    if error_code:
        assert result.returncode and error_code in result.stderr, result.stderr
        return None
    assert result.returncode == 0, result.stderr
    return result.stdout.strip()


def literal(text):
    tag = "$q" + uuid4().hex + "$"
    return tag + text + tag


admin, parent, outsider = (str(uuid4()) for _ in range(3))
for actor in [admin, parent, outsider]:
    sql("insert into auth.users(id,email,email_confirmed_at,is_anonymous) values ('" + actor + "','phase53-" + actor + "@example.invalid',now(),false)")
sql("insert into public.profiles(id,display_name) values ('" + parent + "','Synthetic Parent')")
checks = []


def passed(label):
    checks.append(label)
    print("PASS", label, flush=True)


def manifest():
    rows = []
    payments = []
    markers = [["-", "P", "A", "NP", "-", None], ["P", "-", "P", None, "P", "-"]]
    for index in range(2):
        row = {"excel_row": index + 2, "reviewed": True, "start_reviewed": True,
               "source_id": str(uuid4()), "subscription_source_id": str(uuid4()), "fingerprint": ("c" if index == 0 else "d") * 64,
               "display_name": "Synthetic Import " + str(index), "level": "beginner", "status": "active",
               "birth_date": "2015-01-01", "contact": None, "price_tnd": "60.000" if index == 0 else "90.000",
               "starts_on": "2026-07-01" if index == 0 else None, "ends_before": None,
               "documents": {"certificate": "X" if index == 0 else None, "extract": None}}
        if index == 0:
            row["contact"] = {"source_id": str(uuid4()), "display_name": "Synthetic Guardian", "phone": "+21620123456", "email": None}
        rows.append(row)
        payments.extend({"excel_row": index + 2, "month": month, "raw": markers[index][month-6], "selected": not (index == 0 and month == 6)} for month in range(6, 12))
    return {"format_version": 1, "owner_reviewed": True, "source_digest": "a" * 64, "preview_digest": "b" * 64,
            "mapping_version": "2.0", "billing_year": 2026, "pre_start_policy": "exclude_pre_start",
            "source_rows": [2, 3], "rows": rows, "payments": payments}


def academy():
    return sql("select public.academy_bootstrap('phase53-" + uuid4().hex + "','Synthetic Phase 5.3','" + admin + "','Synthetic Administrator')")


def prepare(value, tenant=None):
    tenant = tenant or academy()
    value = json.loads(json.dumps(value))
    value["preview_digest"] = sha256(json.dumps({k:v for k,v in value.items() if k != "preview_digest"}, sort_keys=True).encode()).hexdigest()
    encoded = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    digest = sha256(encoded.encode()).hexdigest()
    batch = sql("select public.academy_create_import_review('" + tenant + "','" + "a" * 64 + "','2.0','" + value["preview_digest"] + "',2026)", admin)
    state = sql("select state from private.import_batches where id='" + batch + "'")
    if state == "review":
        sql("select public.academy_approve_import_review('" + tenant + "','" + batch + "',1,'" + value["preview_digest"] + "','" + digest + "',true)", admin)
    return tenant, batch, encoded


def apply(target, actor=admin, error_code=None, delay=False):
    tenant, batch, encoded = target
    query = "select public.academy_apply_workbook('" + tenant + "','" + batch + "'," + literal(encoded) + ")"
    if delay:
        query += ";select pg_sleep(1)"
    return sql(query, actor, error_code=error_code)


def counts(tenant):
    tables = {"swimmers": "public.swimmers", "contacts": "private.guardian_contacts", "plans": "private.subscription_plans",
              "subscriptions": "private.swimmer_subscriptions", "months": "private.subscription_monthly_statuses",
              "documents": "private.registration_document_statuses", "details": "private.swimmer_private_details",
              "sources": "private.import_source_links", "runs": "private.workbook_import_runs", "evidence": "private.workbook_payment_evidence",
              "events": "private.workbook_import_events", "audit": "private.academy_extension_audit"}
    parts = ["'" + key + "',(select count(*) from " + table + " where academy_id='" + tenant + "')" for key, table in tables.items()]
    return json.loads(sql("select jsonb_build_object(" + ",".join(parts) + ")"))


def failed_atomically(value, code, label):
    target = prepare(value)
    before = counts(target[0])
    apply(target, error_code=code)
    assert counts(target[0]) == before
    passed(label)


original = prepare(manifest())
tenant = original[0]
run = apply(original)
result = counts(tenant)
assert {key: result[key] for key in ["swimmers", "contacts", "plans", "subscriptions", "months", "documents", "details", "sources", "runs", "evidence", "events"]} == {"swimmers": 2, "contacts": 1, "plans": 2, "subscriptions": 2, "months": 11, "documents": 4, "details": 2, "sources": 5, "runs": 1, "evidence": 12, "events": 1}
passed("committed atomic apply creates exact target and evidence counts")
assert apply(original) == run and counts(tenant) == result
passed("exact manifest retry reuses one committed receipt")
states = json.loads(sql("select jsonb_object_agg(label,n) from (select coalesce(normalized_status,'blank') label,count(*) n from private.subscription_monthly_statuses where academy_id='" + tenant + "' group by normalized_status) t"))
assert states == {"paid": 4, "pending": 1, "unpaid": 1, "unknown": 3, "blank": 2}
assert sql("select count(*) from private.workbook_payment_evidence where academy_id='" + tenant + "' and not selected and source_code='-' and normalized_status='unknown'") == "1"
passed("five payment states, original blank and pre-start evidence stay distinct")
assert sql("select count(*) from private.swimmer_subscriptions where academy_id='" + tenant + "' and parent_visible") == "0"
assert sql("select count(*) from public.guardian_swimmers where academy_id='" + tenant + "'") == "0"
passed("import creates no verified Parent links or published subscriptions")
sql("select public.academy_set_membership('" + tenant + "','" + parent + "','parent',true)", admin)
apply(original, parent, error_code="42501")
apply(original, outsider, error_code="42501")
sql("select public.academy_apply_workbook('" + tenant + "','" + original[1] + "'," + literal(original[2]) + ")", role="anon", error_code="42501")
assert sql("select count(*) from private.workbook_import_runs where academy_id='" + tenant + "'", parent) == "0"
passed("Parent, outsider and anonymous apply access denied and receipt RLS holds")
foreign = academy()
sql("select public.academy_apply_workbook('" + foreign + "','" + original[1] + "'," + literal(original[2]) + ")", admin, error_code="23514")
passed("cross-academy batch reference rejected even for multi-academy Admin")
changed = json.loads(original[2]);changed["rows"][0]["display_name"] = "Synthetic changed manifest"
sql("select public.academy_apply_workbook('" + tenant + "','" + original[1] + "'," + literal(json.dumps(changed)) + ")", admin, error_code="23514")
passed("changed manifest bytes require renewed approval")
value = manifest();value["rows"][1]["level"] = None
failed_atomically(value,"23514","unassigned level aborts prior row writes and audit events")
value = manifest();value["payments"][-1]["raw"] = "invalid"
failed_atomically(value,"23514","late invalid marker rolls back all entity, evidence and audit writes")
value = manifest();value["payments"][-1] = value["payments"][0].copy()
failed_atomically(value,"23505","duplicate source cell aborts the complete batch")
value = manifest();value["payments"].pop()
failed_atomically(value,"23514","incomplete original evidence is rejected")
value = manifest();value["pre_start_policy"] = "hold"
failed_atomically(value,"23514","unapproved pre-start policy is rejected")
value = manifest();value["payments"][0]["selected"] = True
failed_atomically(value,"23514","pre-start cells cannot be silently imported outside the term")
modified = prepare(manifest());modified_run = apply(modified)
swimmer = sql("select id from public.swimmers where academy_id='" + modified[0] + "' order by id limit 1")
sql("select public.academy_save_swimmer('" + modified[0] + "','Synthetic later edit','beginner','active','" + swimmer + "',1,false)",admin)
before = counts(modified[0]);sql("select public.academy_rollback_workbook('" + modified[0] + "','" + modified_run + "')",admin,error_code="40001");assert counts(modified[0]) == before
passed("rollback refuses intervening record edits atomically")
dependent = prepare(manifest());dependent_run = apply(dependent)
swimmer = sql("select id from public.swimmers where academy_id='" + dependent[0] + "' limit 1")
group = sql("select public.academy_save_group('" + dependent[0] + "','Synthetic dependent group','beginner',12::smallint)",admin)
sql("select public.academy_transfer_swimmer('" + dependent[0] + "','" + swimmer + "','" + group + "','2026-01-01')",admin)
sql("select public.academy_rollback_workbook('" + dependent[0] + "','" + dependent_run + "')",admin,error_code="40001")
passed("rollback refuses new group references")
sql("select public.academy_rollback_workbook('" + tenant + "','" + run + "')",parent,error_code="42501")
assert sql("select public.academy_rollback_workbook('" + tenant + "','" + run + "')",admin) == run
rolled = counts(tenant)
assert all(rolled[key] == 0 for key in ["contacts","plans","subscriptions","months","documents","details","sources"])
assert rolled["swimmers"] == 2 and rolled["evidence"] == 12 and rolled["events"] == 2
assert sql("select count(*) from public.swimmers where academy_id='" + tenant + "' and archived_at is null") == "0"
assert rolled["audit"] > result["audit"]
passed("separate committed-batch rollback removes private facts, archives swimmers and preserves evidence/audit")
assert sql("select public.academy_rollback_workbook('" + tenant + "','" + run + "')",admin) == run and counts(tenant) == rolled
apply(original,error_code="40001")
passed("rollback retry is idempotent and compensated imports cannot replay")
# Verify evidence is append-only even for the operator.
sql("delete from private.workbook_payment_evidence where academy_id='" + tenant + "'",error_code="42501")
passed("source evidence remains append-only after compensation")
parallel = prepare(manifest())
with ThreadPoolExecutor(2) as pool:
    first = pool.submit(apply,parallel,admin,None,True)
    time.sleep(.1)
    second = pool.submit(apply,parallel)
    first_id, second_id = first.result().strip(),second.result().strip()
assert first_id == second_id and counts(parallel[0])["runs"] == 1 and counts(parallel[0])["swimmers"] == 2
passed("concurrent apply sessions serialize to one committed batch")
assert sql("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname in ('workbook_import_runs','workbook_payment_evidence','workbook_import_events') and c.relrowsecurity") == "3"
assert sql("select has_function_privilege('anon','public.academy_apply_workbook(uuid,uuid,text)','EXECUTE')") == "f"
assert sql("select has_function_privilege('authenticated','private.workbook_snapshot(uuid,jsonb)','EXECUTE')") == "f"
passed("all new tables have RLS and internal helpers have no browser execution grant")
name_only = manifest()
name_only["rows"][0]["contact"]["phone"] = None
contact_target = prepare(name_only)
contact_run = apply(contact_target)
assert sql("select count(*) from private.guardian_contacts where academy_id='" + contact_target[0] + "' and phone is null") == "1"
sql("select public.academy_rollback_workbook('" + contact_target[0] + "','" + contact_run + "')", admin)
passed("named guardian without phone persists and committed compensation succeeds")

partial = manifest()
partial["rows"] = partial["rows"][:1]
for observation in partial["payments"]:
    if observation["excel_row"] == 3:
        observation["selected"] = False
partial_target = prepare(partial)
partial_run = apply(partial_target)
partial_counts = counts(partial_target[0])
assert partial_counts["swimmers"] == 1 and partial_counts["months"] == 5
assert partial_counts["evidence"] == 12 and partial_counts["documents"] == 2
assert sql("select count(*) from private.workbook_payment_evidence where academy_id='" + partial_target[0] + "' and exclusion_reason='excluded_row'") == "6"
assert apply(partial_target) == partial_run
sql("select public.academy_rollback_workbook('" + partial_target[0] + "','" + partial_run + "')", admin)
assert counts(partial_target[0])["evidence"] == 12
passed("partial batch preserves excluded-row evidence, retry consistency and committed rollback")

# Full workbook-shaped volume with exclusively fictional identities.
volume = manifest()
volume["rows"] = []
volume["payments"] = []
volume["source_rows"] = list(range(2, 33))
for index in range(31):
    row = manifest()["rows"][0]
    row.update(excel_row=index + 2, display_name="Synthetic Volume " + str(index),
               price_tnd=str([60, 70, 80, 90][index % 4]) + ".000",
               starts_on="2026-07-01" if index < 12 else None)
    if index >= 24:
        row["contact"] = None
    else:
        row["contact"]["display_name"] = "Synthetic Volume Guardian " + str(index)
        row["contact"]["phone"] = "+216" + str(20000000 + index)
    volume["rows"].append(row)
    for month in range(6, 12):
        excluded = index < 12 and month == 6
        volume["payments"].append({"excel_row": index + 2, "month": month,
            "raw": "-" if excluded else ["P", "A", "NP", "-", None, "P"][month - 6],
            "selected": not excluded})
full = prepare(volume)
full_run = apply(full)
full_counts = counts(full[0])
expected = {"swimmers": 31, "contacts": 24, "plans": 4, "subscriptions": 31,
            "months": 174, "documents": 62, "details": 31, "sources": 86, "evidence": 186}
assert {key: full_counts[key] for key in expected} == expected
passed("31 fictional rows reconcile to 186 evidence, 174 months, 62 documents and 86 source links")
excluded = json.loads(sql("select jsonb_build_object('evidence',count(*),'unknown',count(*) filter (where normalized_status='unknown'),'unpaid',count(*) filter (where normalized_status='unpaid')) from private.workbook_payment_evidence where academy_id='" + full[0] + "' and exclusion_reason='pre_start_unknown'"))
assert excluded == {"evidence": 12, "unknown": 12, "unpaid": 0}
assert sql("select count(*) from private.subscription_monthly_statuses m join private.swimmer_subscriptions s on s.academy_id=m.academy_id and s.id=m.subscription_id where m.academy_id='" + full[0] + "' and s.starts_on='2026-07-01' and m.billing_month=6") == "0"
assert sql("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and c.relkind in ('r','p') and c.relname in ('payment_transactions','payment_balances','billing_balances','invoices')") == "0"
passed("12 pre-start dashes remain unknown evidence with zero billing rows; no monetary transaction or balance tables exist")
sql("select public.academy_rollback_workbook('" + full[0] + "','" + full_run + "')", admin)
full_rolled = counts(full[0])
assert full_rolled["months"] == 0 and full_rolled["contacts"] == 0
assert full_rolled["evidence"] == 186 and full_rolled["swimmers"] == 31
passed("full-volume committed rollback retains all 186 evidence cells and archived swimmer tombstones")

def select_rows(value, numbers):
    result = json.loads(json.dumps(value))
    result["rows"] = [row for row in result["rows"] if row["excel_row"] in numbers]
    for observation in result["payments"]:
        if observation["excel_row"] not in numbers:
            observation["selected"] = False
    return result

# A second batch shares a plan and administrative contact with the first batch.
series = manifest()
series["rows"][1]["price_tnd"] = "60.000"
series["rows"][1]["contact"] = dict(series["rows"][0]["contact"], source_id=str(uuid4()))
first_batch = prepare(select_rows(series, {2}))
series_tenant = first_batch[0]
first_run = apply(first_batch)
assert counts(series_tenant)["swimmers"] == 1
passed("incremental initial partial batch commits one explicitly selected source row")
second_batch = prepare(select_rows(series, {3}), series_tenant)
second_run = apply(second_batch)
after_append = counts(series_tenant)
assert {k:after_append[k] for k in ["swimmers","contacts","plans","subscriptions","months","documents"]} == {
    "swimmers":2,"contacts":1,"plans":1,"subscriptions":2,"months":11,"documents":4}
assert sql("select count(distinct (excel_row,billing_month)) from private.workbook_payment_evidence where academy_id='" + series_tenant + "'") == "12"
passed("deferred swimmer appends with shared contact and plan reuse and complete source evidence")
assert apply(second_batch) == second_run and counts(series_tenant) == after_append
passed("exact incremental retry creates no duplicate entity, month or receipt")
combined = prepare(series, series_tenant)
combined_run = apply(combined)
after_reuse = counts(series_tenant)
assert all(after_reuse[k] == after_append[k] for k in ["swimmers","contacts","plans","subscriptions","months","documents","sources"])
assert sql("select counts->>'reused_rows' from private.workbook_import_runs where id='" + combined_run + "'") == "2"
passed("overlapping selection records two reused rows with zero duplicate operational writes")
sql("select public.academy_rollback_workbook('" + series_tenant + "','" + first_run + "')",admin,error_code="40001")
sql("select public.academy_rollback_workbook('" + series_tenant + "','" + combined_run + "')",admin)
assert counts(series_tenant)["months"] == 11
passed("active reuse blocks owner rollback and compensating a reuse-only batch preserves other batches")
regenerated = json.loads(json.dumps(series));regenerated["rows"][0]["source_id"] = str(uuid4())
regenerated_target = prepare(regenerated,series_tenant)
before = counts(series_tenant);apply(regenerated_target,error_code="40001");assert counts(series_tenant) == before
passed("regenerated source UUID cannot duplicate the same workbook row")
changed = json.loads(json.dumps(series));changed["rows"][0]["status"] = "trial"
changed_target = prepare(changed,series_tenant)
before = counts(series_tenant);apply(changed_target,error_code="40001");assert counts(series_tenant) == before
passed("conflicting reviewed decisions cannot overwrite a previously imported row")
sql("select public.academy_rollback_workbook('" + series_tenant + "','" + first_run + "')",admin)
assert counts(series_tenant)["months"] == 6 and counts(series_tenant)["contacts"] == 1 and counts(series_tenant)["plans"] == 1
assert sql("select count(*) from private.import_source_links where academy_id='" + series_tenant + "' and batch_id='" + second_batch[1] + "'") == "3"
assert sql("select count(*) from public.swimmers where academy_id='" + series_tenant + "' and archived_at is null") == "1"
passed("rollback of first batch preserves later swimmer, subscription, billing, contact, plan and provenance")
assert apply(second_batch) == second_run
sql("select public.academy_rollback_workbook('" + series_tenant + "','" + second_run + "')",admin)
assert counts(series_tenant)["months"] == 0
passed("later-batch compensation cannot delete retained audit or source evidence")
apply(regenerated_target,error_code="40001")
passed("compensated source tombstones prevent unintended archived-swimmer reimport")

# An existing manual record is a conflict, never an automatic merge.
duplicate = manifest();duplicate["rows"][1]["display_name"] = duplicate["rows"][0]["display_name"]
failed_atomically(duplicate,"40001","same reviewed name and birth date trigger atomic duplicate rejection")
guardian_conflict = manifest();guardian_conflict["rows"][1]["contact"] = dict(guardian_conflict["rows"][0]["contact"],source_id=str(uuid4()),display_name="Synthetic Different Guardian")
failed_atomically(guardian_conflict,"40001","conflicting names on one guardian phone require reconciliation")

edited_series = manifest()
edited_first = prepare(select_rows(edited_series,{2}));apply(edited_first)
swimmer = sql("select id from public.swimmers where academy_id='" + edited_first[0] + "'")
sql("select public.academy_save_swimmer('" + edited_first[0] + "','Synthetic edited after import','beginner','active','" + swimmer + "',1,false)",admin)
edited_series["phone_country"] = "TN"
edited_second = prepare(edited_series,edited_first[0])
before = counts(edited_first[0]);apply(edited_second,error_code="40001");assert counts(edited_first[0]) == before
passed("overlapping import detects post-import edits and aborts all deferred-row writes")

# Split the complete fictional workbook across two committed imports.
volume_first = prepare(select_rows(volume,set(range(2,17))))
apply(volume_first)
volume_second = prepare(select_rows(volume,set(range(17,33))),volume_first[0])
apply(volume_second)
volume_counts = counts(volume_first[0])
assert {key:volume_counts[key] for key in expected} == dict(expected,evidence=372)
assert sql("select count(distinct (excel_row,billing_month)) from private.workbook_payment_evidence where academy_id='" + volume_first[0] + "'") == "186"
assert sql("select count(*) from private.subscription_monthly_statuses where academy_id='" + volume_first[0] + "'") == "174"
passed("two incremental batches reconcile 31 fictional swimmers, 174 operational months and 186 distinct original cells")
assert sql("select count(*) from private.workbook_source_rows where academy_id='" + volume_first[0] + "'",parent) == "0"
assert sql("select count(*) from private.workbook_run_rows where academy_id='" + volume_first[0] + "'",outsider) == "0"
assert sql("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname in ('workbook_source_rows','workbook_run_rows') and c.relrowsecurity") == "2"
passed("source identities and cross-batch ownership ledger enforce Parent and academy isolation")
concurrent_source = manifest()
concurrent_first = prepare(select_rows(concurrent_source,{2}))
concurrent_full = prepare(concurrent_source,concurrent_first[0])
with ThreadPoolExecutor(2) as pool:
    one = pool.submit(apply,concurrent_first,admin,None,True)
    time.sleep(.1)
    two = pool.submit(apply,concurrent_full)
    one.result();two.result()
assert counts(concurrent_first[0])["swimmers"] == 2 and counts(concurrent_first[0])["months"] == 11
passed("different concurrent selections serialize and create each source row only once")
changed_evidence = json.loads(json.dumps(series))
changed_evidence["payments"][1]["raw"] = "NP"
changed_evidence_target = prepare(changed_evidence,series_tenant)
before = counts(series_tenant);apply(changed_evidence_target,error_code="23514");assert counts(series_tenant) == before
passed("changed original marker in a later approved selection is rejected atomically")
changed_coverage = json.loads(json.dumps(series))
changed_coverage["source_rows"].append(4)
changed_coverage["payments"].extend({"excel_row":4,"month":month,"raw":None,"selected":False} for month in range(6,12))
coverage_target = prepare(changed_coverage,series_tenant)
before = counts(series_tenant);apply(coverage_target,error_code="23514");assert counts(series_tenant) == before
passed("same workbook digest cannot silently acquire new source rows between batches")
sql("insert into private.workbook_source_rows default values",parent,error_code="42501")
sql("update private.workbook_run_rows set disposition='created'",admin,error_code="42501")
sql("select * from private.workbook_source_rows",role="anon",error_code="42501")
passed("ownership ledger denies direct Admin and Parent mutation and anonymous reads")
sql("select public.academy_rollback_workbook('" + volume_first[0] + "','" + first_run + "')",admin,error_code="23514")
passed("cross-academy rollback target is unavailable even to a multi-academy Admin")
print("PASS", len(checks), "local integration scenarios; all records were synthetic")


