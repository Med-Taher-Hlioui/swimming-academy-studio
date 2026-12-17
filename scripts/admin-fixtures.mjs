// Only for the disposable Phase 3 stack; never call hosted Auth endpoints.
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const endpoint = process.env.SHARK_LOCAL_SUPABASE_URL;
const secret = process.env.SHARK_SMOKE_SECRET;
const container = process.argv[2];
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(endpoint??"") || !secret?.startsWith("sb_secret_") ||
    !/^supabase_db_shark-p3-[a-f0-9]{10}$/.test(container??"")) throw new Error("Disposable local stack required.");
const dockerEnv = Object.fromEntries(Object.entries(process.env).filter(([key])=>!["DOCKER_HOST","DOCKER_CONTEXT","DOCKER_TLS_VERIFY","DOCKER_CERT_PATH","SHARK_SMOKE_SECRET"].includes(key.toUpperCase())));
const socket = execFileSync("docker",["context","inspect","--format","{{.Endpoints.docker.Host}}"],{env:dockerEnv,encoding:"utf8"}).trim();
if (!/^(?:npipe|unix):\/\//.test(socket)) throw new Error("Local Docker socket required.");
const client=createClient(endpoint,secret,{auth:{persistSession:false,autoRefreshToken:false}});
async function fixture(email) {
  const {data,error}=await client.auth.admin.createUser({email,password:"Synthetic-Local-Phase3-Only!",email_confirm:true});
  if (error || !data.user?.id.match(/^[0-9a-f-]{36}$/)) throw new Error("Synthetic Auth setup failed.");
  return data.user.id;
}
const [admin,parent,other]=await Promise.all(["shark-admin@example.test","shark-parent@example.test","shark-other@example.test"].map(fixture));
const sql=`
begin;
select public.academy_bootstrap('shark-local-admin','Synthetic Shark Academy','${admin}','Synthetic Admin') as academy \\gset
select public.academy_bootstrap('shark-local-other','Synthetic Other Academy','${other}','Synthetic Other Admin') as other_academy \\gset
insert into public.profiles(id,display_name) values ('${parent}','Synthetic Parent');
select set_config('request.jwt.claims','{"sub":"${other}","role":"authenticated"}',true) as auth_other \\gset
select public.academy_save_swimmer(:'other_academy','Synthetic Foreign Swimmer','beginner') as foreign_swimmer \\gset
select set_config('request.jwt.claims','{"sub":"${admin}","role":"authenticated"}',true) as auth_admin \\gset
select public.academy_save_group(:'academy','Synthetic Scheduled Group','beginner',12::smallint) as scheduling_group \\gset
select public.academy_save_coach(:'academy','Synthetic Primary Coach') as scheduling_coach \\gset
select public.academy_assign_coach(:'academy',:'scheduling_group',:'scheduling_coach','2026-01-01',null,true) as primary_assignment \\gset
select public.academy_set_membership(:'academy','${parent}','parent',true) as parent_member \\gset
select public.academy_create_import_review(:'academy',repeat('a',64),'2.0',repeat('b',64),2026) as batch \\gset
select public.academy_quarantine_import_row(:'academy',:'batch',gen_random_uuid(),'duplicate_candidate') as issue \\gset
commit;
select :'academy'||'|'||:'foreign_swimmer';
`;
const output=execFileSync("docker",["exec","-i",container,"psql","-XqAt","-v","ON_ERROR_STOP=1","-U","postgres","-d","postgres"],{env:dockerEnv,input:sql,encoding:"utf8"});
process.stdout.write(output.trim());

