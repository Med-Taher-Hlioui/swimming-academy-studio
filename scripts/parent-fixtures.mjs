// Only for the disposable Phase 4 stack; never call hosted Auth endpoints.
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const endpoint = process.env.SHARK_LOCAL_SUPABASE_URL;
const secret = process.env.SHARK_SMOKE_SECRET;
const container = process.argv[2];
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(endpoint??"") || !secret?.startsWith("sb_secret_") ||
    !/^supabase_db_shark-p4-[a-f0-9]{10}$/.test(container??"")) throw new Error("Disposable local stack required.");
const dockerEnv = Object.fromEntries(Object.entries(process.env).filter(([key])=>!["DOCKER_HOST","DOCKER_CONTEXT","DOCKER_TLS_VERIFY","DOCKER_CERT_PATH","SHARK_SMOKE_SECRET"].includes(key.toUpperCase())));
const socket = execFileSync("docker",["context","inspect","--format","{{.Endpoints.docker.Host}}"],{env:dockerEnv,encoding:"utf8"}).trim();
if (!/^(?:npipe|unix):\/\//.test(socket)) throw new Error("Local Docker socket required.");
const client=createClient(endpoint,secret,{auth:{persistSession:false,autoRefreshToken:false}});
async function fixture(email) {
  const {data,error}=await client.auth.admin.createUser({email,password:"Synthetic-Local-Phase4-Only!",email_confirm:true});
  if (error || !data.user?.id.match(/^[0-9a-f-]{36}$/)) throw new Error("Synthetic Auth setup failed.");
  return data.user.id;
}
const [admin,parent]=await Promise.all(["phase4-admin@example.test","phase4-parent@example.test","phase4-wrong@example.test"].map(fixture));
const sql=`
begin;
select public.academy_bootstrap('phase4-primary','Synthetic Parent Academy','${admin}','Synthetic Admin') as academy \\gset
select public.academy_bootstrap('phase4-second','Synthetic Second Academy','${admin}','Synthetic Admin') as other \\gset
select public.academy_bootstrap('phase4-denied','Synthetic Unlinked Academy','${admin}','Synthetic Admin') as denied \\gset
select set_config('request.jwt.claims','{"sub":"${admin}","role":"authenticated"}',true) as auth_admin \\gset
select public.academy_save_swimmer(:'academy','Synthetic Linked Child','beginner') as child \\gset
select public.academy_save_swimmer(:'academy','Synthetic Sibling','beginner') as sibling \\gset
select public.academy_save_swimmer(:'academy','Synthetic Unrelated Child','beginner') as unrelated \\gset
select public.academy_save_swimmer(:'other','Synthetic Other Academy Child','beginner') as other_child \\gset
select public.academy_save_group(:'academy','Synthetic Parent Group','beginner',12::smallint,'Synthetic weekly schedule') as swim_group \\gset
select public.academy_save_coach(:'academy','Synthetic Coach') as coach \\gset
select public.academy_assign_coach(:'academy',:'swim_group',:'coach',current_date-30,null,true) as assignment \\gset
select public.academy_transfer_swimmer(:'academy',:'child',:'swim_group',current_date-30) as transfer \\gset
select public.academy_create_session(:'academy',:'swim_group',current_date-10) as old_session \\gset
select public.academy_create_session(:'academy',:'swim_group',current_date-1) as recent \\gset
select public.academy_create_session(:'academy',:'swim_group',current_date+2) as upcoming \\gset
select public.academy_session_status(:'academy',:'old_session','open',1) as old_open \\gset
select public.academy_session_status(:'academy',:'recent','open',1) as recent_open \\gset
select public.academy_mark_attendance(:'academy',:'old_session',:'child','absent',0,gen_random_uuid()) as old_mark \\gset
select public.academy_mark_attendance(:'academy',:'recent',:'child','present',0,gen_random_uuid()) as recent_mark \\gset
select public.academy_save_note(:'academy',:'child','Synthetic shared progress') as shared \\gset
select public.academy_save_note(:'academy',:'child','Synthetic confidential progress') as hidden \\gset
select public.academy_save_note(:'academy',:'child','Synthetic old progress',:'old_session') as old_note \\gset
select public.academy_publish_note(:'academy',:'shared',1) as publish_note \\gset
select public.academy_publish_note(:'academy',:'old_note',1) as publish_old \\gset
select public.academy_save_subscription_plan(:'academy',null,null,'60','Synthetic Plan',60,true) as plan \\gset
select public.academy_open_subscription(:'academy',:'child',:'plan','2026-06-01',null,true) as subscription \\gset
select public.academy_record_monthly_status(:'academy',:'subscription',2026,6,'unknown') as june \\gset
select public.academy_record_monthly_status(:'academy',:'subscription',2026,7,null) as july \\gset
select public.academy_record_monthly_status(:'academy',:'subscription',2026,8,'unpaid') as hidden_month \\gset
select public.academy_save_document_status(:'academy',:'child','certificate',null,'received') as cert \\gset
select public.academy_save_document_status(:'academy',:'child','extract',null,'received') as hidden_doc \\gset
select public.academy_publish_subscription_record(:'academy','subscription',:'subscription',1,true) as pub_subscription \\gset
select public.academy_publish_subscription_record(:'academy','month',:'june',1,true) as pub_june \\gset
select public.academy_publish_subscription_record(:'academy','month',:'july',1,true) as pub_july \\gset
select public.academy_publish_subscription_record(:'academy','document',:'cert',1,true) as pub_cert \\gset
select token as sibling_token from public.academy_issue_invitation(:'academy','phase4-parent@example.test','parent',:'sibling','parent',current_date-3,true) \\gset
select token as other_token from public.academy_issue_invitation(:'other','phase4-parent@example.test','parent',:'other_child','parent',current_date-3,true) \\gset
select set_config('request.jwt.claims','{"sub":"${parent}","role":"authenticated"}',true) as auth_parent \\gset
select public.academy_accept_parent_invitation(:'sibling_token') as sibling_link \\gset
select public.academy_accept_parent_invitation(:'other_token') as other_link \\gset
commit;
select json_build_object('academy',:'academy','other',:'other','denied',:'denied','child',:'child','unrelated',:'unrelated','cutoff',(current_date-3)::text);
`;
const output=execFileSync("docker",["exec","-i",container,"psql","-XqAt","-v","ON_ERROR_STOP=1","-U","postgres","-d","postgres"],{env:dockerEnv,input:sql,encoding:"utf8"});
process.stdout.write(output.trim());

