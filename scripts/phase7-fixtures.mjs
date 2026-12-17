// Phase 7 radar fixtures. Local disposable Supabase stack ONLY; fictional data in an existing synthetic academy.
// Usage (PowerShell, project root):  node scripts/phase7-fixtures.mjs <academy-id>
import { execFileSync } from "node:child_process";

const CONTAINER = "supabase_db_swimming-academy-studio";
const academy = process.argv[2] ?? "";
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(academy)) throw new Error("Pass the local synthetic academy id.");
const dockerEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !["DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"].includes(key.toUpperCase())));
const running = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { env: dockerEnv, encoding: "utf8" }).split(/\r?\n/);
if (!running.includes(CONTAINER)) throw new Error(`Container ${CONTAINER} is not running.`);

const run = Date.now().toString(36);
const sql = `
\\set ON_ERROR_STOP 1
begin;
select '${academy}'::uuid as academy \\gset
select m.profile_id as admin from public.academy_memberships m join public.academies a on a.id = m.academy_id
  where m.academy_id = :'academy' and m.role = 'admin' and m.status = 'active' and a.slug like 'p673-%' limit 1 \\gset
select set_config('request.jwt.claims',json_build_object('sub',:'admin','role','authenticated')::text,true) as claims \\gset
select public.academy_save_group(:'academy','Groupe radar ${run}','beginner',12::smallint,'Lundi, mercredi et vendredi 17h') as grp \\gset
select public.academy_save_coach(:'academy','Coach radar') as coach \\gset
select public.academy_assign_coach(:'academy',:'grp',:'coach',current_date-40,null,true) as assignment \\gset
select public.academy_save_swimmer(:'academy','Yasmine Radar','beginner') as yasmine \\gset
select public.academy_save_swimmer(:'academy','Omar Radar','beginner') as omar \\gset
select public.academy_save_swimmer(:'academy','Sami Radar','beginner') as sami \\gset
select public.academy_transfer_swimmer(:'academy',:'yasmine',:'grp',current_date-40) as t1 \\gset
select public.academy_transfer_swimmer(:'academy',:'omar',:'grp',current_date-40) as t2 \\gset
select public.academy_transfer_swimmer(:'academy',:'sami',:'grp',current_date-40) as t3 \\gset
select public.academy_save_guardian_contact(:'academy',null,null,'Mère de Yasmine (fictive)','+21620000001','parent.yasmine@example.test',false) as contact \\gset
select public.academy_link_guardian_contact(:'academy',:'yasmine',:'contact',true) as link \\gset
select public.academy_create_session(:'academy',:'grp',current_date-9) as s1 \\gset
select public.academy_create_session(:'academy',:'grp',current_date-7) as s2 \\gset
select public.academy_create_session(:'academy',:'grp',current_date-5) as s3 \\gset
select public.academy_create_session(:'academy',:'grp',current_date-2) as s4 \\gset
select public.academy_create_session(:'academy',:'grp',current_date-1) as s5 \\gset
select public.academy_session_status(:'academy',:'s1','open',1) as o1 \\gset
select public.academy_session_status(:'academy',:'s2','open',1) as o2 \\gset
select public.academy_session_status(:'academy',:'s3','open',1) as o3 \\gset
select public.academy_session_status(:'academy',:'s4','open',1) as o4 \\gset
select public.academy_session_status(:'academy',:'s5','open',1) as o5 \\gset
select public.academy_mark_attendance(:'academy',:'s1',:'yasmine','present',0,gen_random_uuid()) as m01 \\gset
select public.academy_mark_attendance(:'academy',:'s1',:'omar','present',0,gen_random_uuid()) as m02 \\gset
select public.academy_mark_attendance(:'academy',:'s1',:'sami','present',0,gen_random_uuid()) as m03 \\gset
select public.academy_mark_attendance(:'academy',:'s2',:'yasmine','absent',0,gen_random_uuid()) as m04 \\gset
select public.academy_mark_attendance(:'academy',:'s2',:'omar','absent',0,gen_random_uuid()) as m05 \\gset
select public.academy_mark_attendance(:'academy',:'s2',:'sami','present',0,gen_random_uuid()) as m06 \\gset
select public.academy_mark_attendance(:'academy',:'s3',:'yasmine','absent',0,gen_random_uuid()) as m07 \\gset
select public.academy_mark_attendance(:'academy',:'s3',:'omar','excused',0,gen_random_uuid()) as m08 \\gset
select public.academy_mark_attendance(:'academy',:'s3',:'sami','present',0,gen_random_uuid()) as m09 \\gset
select public.academy_mark_attendance(:'academy',:'s4',:'yasmine','absent',0,gen_random_uuid()) as m10 \\gset
select public.academy_mark_attendance(:'academy',:'s4',:'omar','absent',0,gen_random_uuid()) as m11 \\gset
select public.academy_mark_attendance(:'academy',:'s4',:'sami','present',0,gen_random_uuid()) as m12 \\gset
select public.academy_mark_attendance(:'academy',:'s5',:'yasmine','absent',0,gen_random_uuid()) as m13 \\gset
commit;
select 'ok';
`;
execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-XqAt", "-U", "postgres", "-d", "postgres"], { env: dockerEnv, input: sql, encoding: "utf8" });
console.log(`Radar fixtures added to academy ${academy} (group "Groupe radar ${run}").`);
console.log("Expected on /admin/radar: Yasmine = absences consécutives + assiduité faible, Omar = assiduité faible, 1 séance non renseignée (Omar et Sami hier).");
