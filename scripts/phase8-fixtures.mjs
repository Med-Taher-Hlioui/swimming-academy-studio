// Phase 8 performance fixtures. Local disposable Supabase stack ONLY; fictional times for the synthetic children Lina and Adam.
// Usage (PowerShell, project root):  node scripts/phase8-fixtures.mjs <academy-id>
import { execFileSync } from "node:child_process";

const CONTAINER = "supabase_db_swimming-academy-studio";
const LINA = "fb885f7b-58a3-43de-859e-27b50a14fba7", ADAM = "e6e65605-6019-49b0-a89a-c14d0af670fe";
const academy = process.argv[2] ?? "";
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(academy)) throw new Error("Pass the local synthetic academy id.");
const dockerEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !["DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"].includes(key.toUpperCase())));
const running = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { env: dockerEnv, encoding: "utf8" }).split(/\r?\n/);
if (!running.includes(CONTAINER)) throw new Error(`Container ${CONTAINER} is not running.`);

const sex = (swimmer, value) => `select public.academy_save_competition_sex(:'academy','${swimmer}',
  (select row_version from private.swimmer_private_details where academy_id = :'academy' and swimmer_id = '${swimmer}'),'${value}') as sex_${value} \\gset`;
const time = (name, swimmer, event, pool, hundredths, daysAgo, context, competition = null) =>
  `select public.academy_record_swim_result(:'academy','${swimmer}','${event}',${pool},${hundredths},current_date-${daysAgo},'${context}',${competition ? `'${competition.replaceAll("'", "''")}'` : "null"}) as ${name} \\gset`;
const publish = name => `select public.academy_publish_swim_result(:'academy',:'${name}',1,true) as pub_${name} \\gset`;
const skill = (swimmer, code, status, daysAgo = null) =>
  `select public.academy_set_swimmer_skill(:'academy','${swimmer}','${code}',
    (select row_version from public.swimmer_skills where academy_id = :'academy' and swimmer_id = '${swimmer}' and skill_code = '${code}'),
    '${status}',${daysAgo === null ? "null" : `current_date-${daysAgo}`}) as sk_${swimmer.slice(0, 4)}_${code} \\gset`;

const sql = `
\\set ON_ERROR_STOP 1
begin;
select '${academy}'::uuid as academy \\gset
select m.profile_id as admin from public.academy_memberships m join public.academies a on a.id = m.academy_id
  where m.academy_id = :'academy' and m.role = 'admin' and m.status = 'active' and a.slug like 'p673-%' limit 1 \\gset
select set_config('request.jwt.claims',json_build_object('sub',:'admin','role','authenticated')::text,true) as claims \\gset
${sex(LINA, "F")}
${sex(ADAM, "M")}
${time("l1", LINA, "NL-50", 25, 3812, 20, "training")}
${time("l2", LINA, "NL-50", 25, 3655, 6, "competition", "Meeting régional (fictif)")}
${time("l3", LINA, "DOS-50", 25, 4420, 6, "competition", "Meeting régional (fictif)")}
${time("l4", LINA, "BR-50", 25, 4790, 3, "time_trial")}
${time("l5", LINA, "NL-100", 50, 8640, 2, "training")}
${time("a1", ADAM, "NL-50", 25, 3390, 10, "time_trial")}
${time("a2", ADAM, "PAP-50", 25, 3980, 4, "competition", "Coupe d'hiver (fictive)")}
${time("a3", ADAM, "4N-100", 25, 8215, 4, "competition", "Coupe d'hiver (fictive)")}
${publish("l2")}
${publish("l3")}
${publish("a2")}
${skill(LINA, "ventral_float", "achieved", 30)}
${skill(LINA, "flutter_kick", "achieved", 12)}
${skill(LINA, "side_breathing", "working_on")}
${skill(ADAM, "flip_turn", "achieved", 5)}
${skill(ADAM, "racing_dive", "working_on")}
select public.academy_set_season_category(:'academy','${LINA}','2026-2027',
  (select row_version from public.swimmer_season_categories where academy_id = :'academy' and swimmer_id = '${LINA}' and season = '2026-2027'),'BENJAMINS') as cat \\gset
commit;
select 'ok';
`;
execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-XqAt", "-U", "postgres", "-d", "postgres"], { env: dockerEnv, input: sql, encoding: "utf8" });
console.log(`Performance fixtures added to academy ${academy}: 8 times (3 published), 5 skills (3 achieved), 1 season category.`);
console.log("Expected for the parent account: Lina sees 2 published times (NL-50 36.55, DOS-50 44.20) and 2 achieved skills; Adam sees PAP-50 39.80 and 1 achieved skill.");
