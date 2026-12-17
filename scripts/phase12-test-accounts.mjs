// Test accounts for the academy owner (Mehdi) on the LOCAL stack only. Synthetic academy and fictional children.
// Creates or resets 3 accounts with fresh random passwords:
//   mehdiadmin@shark.com  → Admin of the local academy
//   parent@shark.com      → Parent, verified guardian of Lina and Adam (fictional)
//   coach@shark.com       → Coach, card "Coach de test", assigned to Lina and Adam's group
// Passwords are printed here and saved to .local-dev/test-accounts.md (git-ignored). They are never written to the repo.
// Usage (PowerShell, project root):  node scripts/phase12-test-accounts.mjs <academy-id>
import { execFileSync, execSync } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const CONTAINER = "supabase_db_swimming-academy-studio";
const LINA = "fb885f7b-58a3-43de-859e-27b50a14fba7", ADAM = "e6e65605-6019-49b0-a89a-c14d0af670fe";
const academy = process.argv[2] ?? "";
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(academy)) throw new Error("Pass the local academy id.");

const status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const values = Object.values(status).filter(v => typeof v === "string");
const endpoint = values.find(v => /^http:\/\/127\.0\.0\.1:54321$/.test(v));
const secret = values.find(v => v.startsWith("sb_secret_"));
if (!endpoint || !secret) throw new Error("Local Supabase stack on 127.0.0.1:54321 required (run: npx supabase start).");
const dockerEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !["DOCKER_HOST", "DOCKER_CONTEXT", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"].includes(key.toUpperCase())));
const running = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { env: dockerEnv, encoding: "utf8" }).split(/\r?\n/);
if (!running.includes(CONTAINER)) throw new Error(`Container ${CONTAINER} is not running.`);

// Readable but strong: 3 words + 2 digits + symbol, e.g. "Requin-Plage-Vague-47!".
const words = ["Requin", "Vague", "Plage", "Dauphin", "Corail", "Marin", "Bassin", "Nageur", "Sable", "Phare", "Ecume", "Lagon", "Mouette", "Recif", "Ocean", "Perle"];
const password = () => `${[0, 1, 2].map(() => words[randomInt(words.length)]).join("-")}-${randomInt(10, 100)}!`;

const client = createClient(endpoint, secret, { auth: { persistSession: false, autoRefreshToken: false } });
async function account(email) {
  const secretValue = password();
  const { data: list, error: listError } = await client.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) throw new Error("Could not list local users.");
  const existing = list.users.find(user => user.email?.toLowerCase() === email);
  if (existing) {
    const { error } = await client.auth.admin.updateUserById(existing.id, { password: secretValue, email_confirm: true });
    if (error) throw new Error(`Could not reset ${email}.`);
    return { email, id: existing.id, password: secretValue };
  }
  const { data, error } = await client.auth.admin.createUser({ email, password: secretValue, email_confirm: true });
  if (error || !data.user) throw new Error(`Could not create ${email}.`);
  return { email, id: data.user.id, password: secretValue };
}
const admin = await account("mehdiadmin@shark.com");
const parent = await account("parent@shark.com");
const coach = await account("coach@shark.com");

const sql = `
\\set ON_ERROR_STOP 1
begin;
do $accounts$
declare
  v_academy uuid := '${academy}'; v_owner uuid; v_owner_member uuid; v_parent_member uuid; v_coach_member uuid; v_card uuid; v_group uuid;
begin
  select m.profile_id,m.id into v_owner,v_owner_member from public.academy_memberships m join public.academies a on a.id = m.academy_id
    where m.academy_id = v_academy and m.role = 'admin' and m.status = 'active' and a.status = 'active' limit 1;
  if v_owner is null then raise exception 'No active admin in this academy'; end if;
  perform set_config('request.jwt.claims',json_build_object('sub',v_owner,'role','authenticated')::text,true);

  insert into public.profiles(id,display_name) values
    ('${admin.id}','Mehdi (propriétaire)'),('${parent.id}','Parent de test'),('${coach.id}','Coach de test')
  on conflict (id) do nothing;

  perform public.academy_set_membership(v_academy,'${admin.id}','admin',true);
  v_parent_member := public.academy_set_membership(v_academy,'${parent.id}','parent',true);
  v_coach_member := public.academy_set_membership(v_academy,'${coach.id}','coach',true);

  -- Parent: verified guardian of the two fictional children, history visible from four months ago.
  insert into public.guardian_swimmers(academy_id,parent_membership_id,swimmer_id,relationship,verified_at,verified_by_membership_id,history_visible_from)
  select v_academy,v_parent_member,s.id,'parent',clock_timestamp(),v_owner_member,current_date - 120
  from (values ('${LINA}'::uuid),('${ADAM}'::uuid)) s(id)
  where not exists(select 1 from public.guardian_swimmers g where g.academy_id = v_academy and g.parent_membership_id = v_parent_member
    and g.swimmer_id = s.id and g.revoked_at is null);

  -- Coach: own card, assigned (not primary) to Lina's current group so the coach sees the same children.
  select id into v_card from public.coaches where academy_id = v_academy and membership_id = v_coach_member;
  if v_card is null then v_card := public.academy_save_coach(v_academy,'Coach de test',p_membership => v_coach_member); end if;
  select gs.group_id into v_group from public.group_swimmers gs where gs.academy_id = v_academy and gs.swimmer_id = '${LINA}'
    and gs.cancelled_at is null and gs.valid_from <= current_date and (gs.valid_until is null or gs.valid_until > current_date) limit 1;
  if v_group is not null and not exists(select 1 from public.group_coaches gc where gc.academy_id = v_academy and gc.group_id = v_group
      and gc.coach_id = v_card and gc.cancelled_at is null and (gc.valid_until is null or gc.valid_until > current_date)) then
    perform public.academy_assign_coach(v_academy,v_group,v_card,current_date,null,false);
  end if;
end
$accounts$;
commit;
select 'ok';
`;
execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-XqAt", "-U", "postgres", "-d", "postgres"], { env: dockerEnv, input: sql, encoding: "utf8" });

const when = new Date().toISOString().slice(0, 16).replace("T", " ");
const lines = [
  "", `## Comptes de test pour Mehdi (${when}, base locale)`, "",
  "| Espace | Adresse de connexion | E-mail | Mot de passe |", "|---|---|---|---|",
  `| Administration | http://127.0.0.1:3196/admin/login | ${admin.email} | ${admin.password} |`,
  `| Parent (Lina et Adam, fictifs) | http://127.0.0.1:3196/parent/login | ${parent.email} | ${parent.password} |`,
  `| Entraîneur | http://127.0.0.1:3196/coach/login | ${coach.email} | ${coach.password} |`,
  "", "Relancer le script remplace ces mots de passe par de nouveaux.", "",
];
mkdirSync(new URL("../.local-dev/", import.meta.url), { recursive: true });
appendFileSync(new URL("../.local-dev/test-accounts.md", import.meta.url), lines.join("\n"), "utf8");
console.log(lines.join("\n"));
console.log("Saved to .local-dev/test-accounts.md (git-ignored).");
