// Phase 6.7.3 synthetic fixtures. Local disposable Supabase stack ONLY.
// Creates @example.test accounts and fictional records; never calls a hosted endpoint.
// Usage (PowerShell, project root):  node scripts/phase673-fixtures.mjs
import { execFileSync, execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const CONTAINER = "supabase_db_swimming-academy-studio";
// Synthetic local-only password shared by every fixture account of this phase.
const PASSWORD = "Synthetic-Local-Phase673-Only!";

const status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const values = Object.values(status).filter(v => typeof v === "string");
const endpoint = values.find(v => /^http:\/\/127\.0\.0\.1:54321$/.test(v));
const secret = values.find(v => v.startsWith("sb_secret_"));
const publishable = values.find(v => v.startsWith("sb_publishable_"));
if (!endpoint || !secret || !publishable) throw new Error("Local Supabase stack on 127.0.0.1:54321 required (run: npx supabase start).");

const dockerEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !["DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"].includes(key.toUpperCase())));
const socket = execFileSync("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], { env: dockerEnv, encoding: "utf8" }).trim();
if (!/^(?:npipe|unix):\/\//.test(socket)) throw new Error("Local Docker socket required.");
const running = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { env: dockerEnv, encoding: "utf8" }).split(/\r?\n/);
if (!running.includes(CONTAINER)) throw new Error(`Container ${CONTAINER} is not running.`);

const run = Date.now().toString(36);
const email = role => `p673-${run}-${role}@example.test`;
const client = createClient(endpoint, secret, { auth: { persistSession: false, autoRefreshToken: false } });
async function account(role) {
  const { data, error } = await client.auth.admin.createUser({ email: email(role), password: PASSWORD, email_confirm: true });
  if (error || !/^[0-9a-f-]{36}$/.test(data.user?.id ?? "")) throw new Error(`Synthetic Auth setup failed for ${role}.`);
  return data.user.id;
}
const admin = await account("admin");
const parent = await account("parent");
const otherAdmin = await account("other-admin");

const sql = `
begin;
select public.academy_bootstrap('p673-${run}','Académie synthétique 6.7.3','${admin}','Admin synthétique') as academy \\gset
select public.academy_bootstrap('p673-${run}-other','Autre académie synthétique','${otherAdmin}','Autre admin synthétique') as other \\gset
insert into public.profiles(id,display_name) values ('${parent}','Parent synthétique') on conflict (id) do nothing;
select set_config('request.jwt.claims','{"sub":"${otherAdmin}","role":"authenticated"}',true) as auth_other \\gset
select public.academy_save_swimmer(:'other','Enfant autre académie','beginner') as other_child \\gset
select set_config('request.jwt.claims','{"sub":"${admin}","role":"authenticated"}',true) as auth_admin \\gset
select public.academy_save_swimmer(:'academy','Lina Synthétique','beginner') as child \\gset
select public.academy_save_swimmer(:'academy','Adam Synthétique','beginner') as sibling \\gset
select public.academy_save_swimmer(:'academy','Enfant non lié','beginner') as unrelated \\gset
select public.academy_save_group(:'academy','Groupe synthétique','beginner',12::smallint,'Mardi et jeudi 18h') as swim_group \\gset
select public.academy_save_coach(:'academy','Coach synthétique') as coach \\gset
select public.academy_assign_coach(:'academy',:'swim_group',:'coach',current_date-30,null,true) as assignment \\gset
select public.academy_transfer_swimmer(:'academy',:'child',:'swim_group',current_date-30) as t_child \\gset
select public.academy_transfer_swimmer(:'academy',:'sibling',:'swim_group',current_date-30) as t_sibling \\gset
select public.academy_transfer_swimmer(:'academy',:'unrelated',:'swim_group',current_date-30) as t_unrelated \\gset
select public.academy_create_session(:'academy',:'swim_group',current_date-10) as old_session \\gset
select public.academy_create_session(:'academy',:'swim_group',current_date-1) as recent \\gset
select public.academy_create_session(:'academy',:'swim_group',current_date+2) as upcoming \\gset
select public.academy_session_status(:'academy',:'old_session','open',1) as old_open \\gset
select public.academy_session_status(:'academy',:'recent','open',1) as recent_open \\gset
select public.academy_mark_attendance(:'academy',:'old_session',:'child','absent',0,gen_random_uuid()) as m1 \\gset
select public.academy_mark_attendance(:'academy',:'recent',:'child','present',0,gen_random_uuid()) as m2 \\gset
select public.academy_mark_attendance(:'academy',:'recent',:'sibling','present',0,gen_random_uuid()) as m3 \\gset
select public.academy_mark_attendance(:'academy',:'recent',:'unrelated','absent',0,gen_random_uuid()) as m4 \\gset
select public.academy_save_note(:'academy',:'child','Note publiée : très bon travail en dos crawlé') as shared \\gset
select public.academy_save_note(:'academy',:'child','Note interne : ne doit pas être visible par le parent') as hidden \\gset
select public.academy_save_note(:'academy',:'sibling','Note publiée : progrès en respiration') as sib_note \\gset
select public.academy_publish_note(:'academy',:'shared',1) as p1 \\gset
select public.academy_publish_note(:'academy',:'sib_note',1) as p2 \\gset
select public.academy_save_subscription_plan(:'academy',null,null,'60','Formule synthétique',60,true) as plan \\gset
select public.academy_open_subscription(:'academy',:'child',:'plan',date_trunc('month',current_date)::date,null,true) as subscription \\gset
select public.academy_record_monthly_status(:'academy',:'subscription',extract(year from current_date)::int,extract(month from current_date)::int,'paid') as this_month \\gset
select public.academy_save_document_status(:'academy',:'child','certificate',null,'received') as cert \\gset
select public.academy_publish_subscription_record(:'academy','subscription',:'subscription',1,true) as ps \\gset
select public.academy_publish_subscription_record(:'academy','month',:'this_month',1,true) as pm \\gset
select public.academy_publish_subscription_record(:'academy','document',:'cert',1,true) as pd \\gset
select public.academy_create_import_review(:'academy',repeat('a',64),'2.0',repeat('b',64),2026) as batch \\gset
select public.academy_quarantine_import_row(:'academy',:'batch',gen_random_uuid(),'duplicate_candidate') as issue \\gset
select token as child_token from public.academy_issue_invitation(:'academy','${email("parent")}','parent',:'child','parent',current_date-30,true) \\gset
select token as sibling_token from public.academy_issue_invitation(:'academy','${email("parent")}','parent',:'sibling','parent',current_date-30,true) \\gset
select set_config('request.jwt.claims','{"sub":"${parent}","role":"authenticated","email":"${email("parent")}"}',true) as auth_parent \\gset
select public.academy_accept_parent_invitation(:'child_token') as link_child \\gset
select public.academy_accept_parent_invitation(:'sibling_token') as link_sibling \\gset
commit;
select json_build_object('academy',:'academy','child',:'child','sibling',:'sibling','unrelated',:'unrelated','other_child',:'other_child');
`;
const out = execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"],
  { env: dockerEnv, input: sql, encoding: "utf8" }).trim().split(/\r?\n/).at(-1);
const ids = JSON.parse(out);

console.log("\nFixtures created (synthetic, local only).");
console.log(`Admin account : ${email("admin")}`);
console.log(`Parent account: ${email("parent")}  (linked to Lina + Adam)`);
console.log("Password      : see PASSWORD in scripts/phase673-fixtures.mjs");
console.log(`IDs           : ${JSON.stringify(ids)}`);
console.log("\nStart the app with these lines (same PowerShell window):\n");
console.log(`$env:SHARK_LOCAL_ADMIN="1"; $env:SHARK_LOCAL_PARENT="1"; $env:SHARK_LOCAL_SUPABASE_URL="${endpoint}"; $env:SHARK_LOCAL_SUPABASE_PUBLISHABLE_KEY="${publishable}"; $env:SHARK_LOCAL_ACADEMY_ID="${ids.academy}"`);
console.log("npx next dev -p 3196 -H 127.0.0.1");
