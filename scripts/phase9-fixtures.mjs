// Phase 9 coach fixtures. Local disposable Supabase stack ONLY; fictional data in the existing synthetic academy.
// Creates one @example.test coach account (same synthetic password as scripts/phase673-fixtures.mjs), a coach card linked
// through the real coach invitation flow, a group of 3 fictional swimmers and a session today.
// Usage (PowerShell, project root):  node scripts/phase9-fixtures.mjs <academy-id>
import { execFileSync, execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const CONTAINER = "supabase_db_swimming-academy-studio";
const academy = process.argv[2] ?? "";
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(academy)) throw new Error("Pass the local synthetic academy id.");
const PASSWORD = /const PASSWORD\s*=\s*"([^"]+)"/.exec(readFileSync(new URL("./phase673-fixtures.mjs", import.meta.url), "utf8"))?.[1];
if (!PASSWORD) throw new Error("Synthetic password not found in scripts/phase673-fixtures.mjs.");

const status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const values = Object.values(status).filter(v => typeof v === "string");
const endpoint = values.find(v => /^http:\/\/127\.0\.0\.1:54321$/.test(v));
const secret = values.find(v => v.startsWith("sb_secret_"));
if (!endpoint || !secret) throw new Error("Local Supabase stack on 127.0.0.1:54321 required (run: npx supabase start).");
const dockerEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !["DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"].includes(key.toUpperCase())));
const running = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { env: dockerEnv, encoding: "utf8" }).split(/\r?\n/);
if (!running.includes(CONTAINER)) throw new Error(`Container ${CONTAINER} is not running.`);

const run = Date.now().toString(36);
const coachEmail = `p9-${run}-coach@example.test`;
const client = createClient(endpoint, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await client.auth.admin.createUser({ email: coachEmail, password: PASSWORD, email_confirm: true });
if (error || !/^[0-9a-f-]{36}$/.test(data.user?.id ?? "")) throw new Error("Synthetic coach account setup failed.");
const coachUser = data.user.id;

const claims = id => `select set_config('request.jwt.claims',json_build_object('sub','${id}','role','authenticated')::text,true) as claims \\gset`;
const sql = `
\\set ON_ERROR_STOP 1
begin;
select '${academy}'::uuid as academy \\gset
select m.profile_id as admin from public.academy_memberships m join public.academies a on a.id = m.academy_id
  where m.academy_id = :'academy' and m.role = 'admin' and m.status = 'active' and a.slug like 'p673-%' limit 1 \\gset
select set_config('request.jwt.claims',json_build_object('sub',:'admin','role','authenticated')::text,true) as claims \\gset
select public.academy_save_coach(:'academy','Coach Sami (fictif)') as card \\gset
select token from public.academy_issue_coach_invitation(:'academy',:'card','${coachEmail}') \\gset
select public.academy_save_group(:'academy','Groupe entraîneur ${run}','developing',12::smallint,'Mardi et jeudi 18h') as grp \\gset
select public.academy_assign_coach(:'academy',:'grp',:'card',current_date-30,null,true) as assignment \\gset
select public.academy_save_swimmer(:'academy','Ines Coach (fictive)','developing') as s1 \\gset
select public.academy_save_swimmer(:'academy','Youssef Coach (fictif)','developing') as s2 \\gset
select public.academy_save_swimmer(:'academy','Nour Coach (fictive)','developing') as s3 \\gset
select public.academy_transfer_swimmer(:'academy',:'s1',:'grp',current_date-30) as t1 \\gset
select public.academy_transfer_swimmer(:'academy',:'s2',:'grp',current_date-30) as t2 \\gset
select public.academy_transfer_swimmer(:'academy',:'s3',:'grp',current_date-30) as t3 \\gset
select public.academy_create_session(:'academy',:'grp',current_date) as today_session \\gset
select public.academy_record_swim_result(:'academy',:'s1','NL-50',25,3890,current_date-21,'training',null) as r1 \\gset
select public.academy_record_swim_result(:'academy',:'s1','NL-50',25,3760,current_date-14,'time_trial',null) as r2 \\gset
select public.academy_record_swim_result(:'academy',:'s1','NL-50',25,3705,current_date-7,'training',null) as r3 \\gset
select public.academy_record_swim_result(:'academy',:'s1','DOS-50',25,4480,current_date-7,'training',null) as r4 \\gset
${claims(coachUser)}
select public.academy_accept_coach_invitation(:'token') as accepted \\gset
commit;
select 'ok';
`;
execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-XqAt", "-U", "postgres", "-d", "postgres"], { env: dockerEnv, input: sql, encoding: "utf8" });

console.log("\nCoach fixtures created (synthetic, local only).");
console.log(`Coach account : ${coachEmail}`);
console.log("Password      : see PASSWORD in scripts/phase673-fixtures.mjs");
console.log(`Coach card    : "Coach Sami (fictif)", group "Groupe entraîneur ${run}" with Ines, Youssef and Nour, one session today.`);
console.log("Expected      : the coach sees Ines, Youssef and Nour only (not Lina or Adam), and can take today's attendance.");
console.log("\nAdd SHARK_LOCAL_COACH to the env line before starting the app (same PowerShell window):");
console.log('$env:SHARK_LOCAL_COACH="1"');
