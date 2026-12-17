// Phase 10 parent fixtures. Local disposable Supabase stack ONLY; fictional data for the synthetic children Lina and Adam.
// Adds published progress for Lina, a published coach-style note, two recent absences for Adam and an expiring certificate for Lina.
// Usage (PowerShell, project root):  node scripts/phase10-fixtures.mjs <academy-id>
import { execFileSync } from "node:child_process";

const CONTAINER = "supabase_db_swimming-academy-studio";
const LINA = "fb885f7b-58a3-43de-859e-27b50a14fba7", ADAM = "e6e65605-6019-49b0-a89a-c14d0af670fe";
const academy = process.argv[2] ?? "";
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(academy)) throw new Error("Pass the local synthetic academy id.");
const dockerEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !["DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"].includes(key.toUpperCase())));
const running = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { env: dockerEnv, encoding: "utf8" }).split(/\r?\n/);
if (!running.includes(CONTAINER)) throw new Error(`Container ${CONTAINER} is not running.`);

const sql = `
\\set ON_ERROR_STOP 1
begin;
do $fixture$
declare
  v_academy uuid := '${academy}'; v_admin uuid; v_group uuid; v_session uuid; v_day date; v_version bigint; v_doc record; v_result uuid; v_note uuid;
  v_days date[] := array[]::date[];
begin
  select m.profile_id into v_admin from public.academy_memberships m join public.academies a on a.id = m.academy_id
    where m.academy_id = v_academy and m.role = 'admin' and m.status = 'active' and a.slug like 'p673-%' limit 1;
  if v_admin is null then raise exception 'Synthetic p673 academy required'; end if;
  perform set_config('request.jwt.claims',json_build_object('sub',v_admin,'role','authenticated')::text,true);

  -- Lina: an improving 50 m freestyle series, published.
  foreach v_result in array array[
    public.academy_record_swim_result(v_academy,'${LINA}','NL-50',25,3770,(current_date - 62),'training',null),
    public.academy_record_swim_result(v_academy,'${LINA}','NL-50',25,3610,(current_date - 2),'time_trial',null),
    public.academy_record_swim_result(v_academy,'${LINA}','BR-50',25,5240,(current_date - 2),'time_trial',null)]
  loop
    select row_version into v_version from public.swim_results where id = v_result;
    perform public.academy_publish_swim_result(v_academy,v_result,v_version,true);
  end loop;
  perform public.academy_set_swimmer_skill(v_academy,'${LINA}','dorsal_float',
    (select row_version from public.swimmer_skills where academy_id = v_academy and swimmer_id = '${LINA}' and skill_code = 'dorsal_float'),'achieved',current_date - 4);

  -- A published note for Lina (written and published by the synthetic Admin).
  v_note := public.academy_save_note(v_academy,'${LINA}','Très bonne séance : la coulée après le virage progresse nettement. Continuez les battements à la maison !');
  perform public.academy_publish_note(v_academy,v_note,1);

  -- Lina: certificate received, valid for 20 more days, published.
  perform public.academy_save_document_status(v_academy,'${LINA}','certificate',
    (select row_version from public.academy_admin_registration_document_statuses where academy_id = v_academy and swimmer_id = '${LINA}' and document_type = 'certificate'),'received');
  select id,row_version into v_doc from public.academy_admin_registration_document_statuses where academy_id = v_academy and swimmer_id = '${LINA}' and document_type = 'certificate';
  perform public.academy_save_document_expiry(v_academy,'${LINA}','certificate',v_doc.row_version,current_date + 20);
  select id,row_version into v_doc from public.academy_admin_registration_document_statuses where academy_id = v_academy and swimmer_id = '${LINA}' and document_type = 'certificate';
  perform public.academy_publish_subscription_record(v_academy,'document',v_doc.id,v_doc.row_version,true);

  -- Adam: two recent sessions in his current group, marked absent, so the feed shows an absence alert.
  select gs.group_id into v_group from public.group_swimmers gs where gs.academy_id = v_academy and gs.swimmer_id = '${ADAM}'
    and gs.cancelled_at is null and gs.valid_from <= current_date and (gs.valid_until is null or gs.valid_until > current_date) limit 1;
  if v_group is null then raise exception 'Adam has no current group'; end if;
  for v_day in select d::date from generate_series(current_date - 20, current_date - 1, interval '1 day') d order by d desc loop
    exit when cardinality(v_days) = 2;
    continue when exists(select 1 from public.sessions s where s.academy_id = v_academy and s.group_id = v_group and s.session_date = v_day);
    v_session := public.academy_create_session(v_academy,v_group,v_day);
    perform public.academy_session_status(v_academy,v_session,'open',1);
    perform public.academy_mark_attendance(v_academy,v_session,'${ADAM}','absent',
      (select attendance_version from public.session_roster where session_id = v_session and swimmer_id = '${ADAM}'),gen_random_uuid());
    v_days := v_days || v_day;
  end loop;
end
$fixture$;
commit;
select 'ok';
`;
execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-XqAt", "-U", "postgres", "-d", "postgres"], { env: dockerEnv, input: sql, encoding: "utf8" });
console.log(`Parent fixtures added to academy ${academy}.`);
console.log("Expected for the parent account:");
console.log("- Lina · Accueil: latest note, progress line \"−1,6 s sur le 50 m nage libre (bassin de 25 m) depuis …\", attendance card.");
console.log("- Lina · Progrès: best times, improvements, achieved skills.");
console.log("- Notifications: new note for Lina, certificate expiring for Lina, absence alert for Adam (2 absences de suite).");
