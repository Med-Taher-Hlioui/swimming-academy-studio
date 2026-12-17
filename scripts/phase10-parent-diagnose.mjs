// Phase 10 diagnosis: signs in as the synthetic parent on the LOCAL stack and runs each parent read, printing which one fails.
// Usage (PowerShell, project root):  node scripts/phase10-parent-diagnose.mjs
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const ACADEMY = "b62955f1-4eda-4ae1-a5f9-7ec0fece2c7a", LINA = "fb885f7b-58a3-43de-859e-27b50a14fba7", ADAM = "e6e65605-6019-49b0-a89a-c14d0af670fe";
const EMAIL = "p673-mxk61z1r-parent@example.test";
const PASSWORD = /const PASSWORD\s*=\s*"([^"]+)"/.exec(readFileSync(new URL("./phase673-fixtures.mjs", import.meta.url), "utf8"))?.[1];
const status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const values = Object.values(status).filter(v => typeof v === "string");
const endpoint = values.find(v => /^http:\/\/127\.0\.0\.1:54321$/.test(v));
const publishable = values.find(v => v.startsWith("sb_publishable_"));
if (!endpoint || !publishable || !PASSWORD) throw new Error("Local stack and fixture password required.");

const client = createClient(endpoint, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
const { error: signIn } = await client.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
if (signIn) throw new Error("Parent sign-in failed: " + signIn.message);

const { data: { user } } = await client.auth.getUser();
const { data: member } = await client.from("academy_memberships").select("id").eq("academy_id", ACADEMY).eq("profile_id", user.id).eq("role", "parent").eq("status", "active").maybeSingle();
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const checks = {
  "memberships + academies": () => client.from("academy_memberships").select("academy_id,academies!academy_memberships_academy_id_fkey!inner(id,name)").eq("profile_id", user.id).eq("role", "parent").eq("status", "active").eq("academies.status", "active").limit(5),
  "academies (active)": () => client.from("academies").select("id").eq("id", ACADEMY).eq("status", "active").limit(1),
  "guardian_swimmers + swimmers": () => client.from("guardian_swimmers").select("relationship,swimmers!inner(id,display_name,level)").eq("academy_id", ACADEMY).eq("parent_membership_id", member?.id ?? "").is("revoked_at", null).limit(5),
  "parent_subscriptions (Lina)": () => client.rpc("academy_parent_subscriptions", { p_academy: ACADEMY, p_swimmer: LINA }).select("id,swimmer_id,monthly_price_tnd::text,starts_on,ends_before,lifecycle"),
  "parent_months (Lina)": () => client.rpc("academy_parent_months", { p_academy: ACADEMY, p_swimmer: LINA }).select("subscription_id,billing_year,billing_month,normalized_status"),
  "group_swimmers + groups": () => client.from("group_swimmers").select("group_id,groups!inner(id,name,level,schedule_label,archived_at)").eq("academy_id", ACADEMY).eq("swimmer_id", LINA).is("cancelled_at", null).lte("valid_from", today).or(`valid_until.is.null,valid_until.gt.${today}`).limit(5),
  "schedule_rules": () => client.from("schedule_rules").select("id,group_id,weekday,starts_local,ends_local,timezone,valid_from,valid_until").eq("academy_id", ACADEMY).is("cancelled_at", null).lte("valid_from", today).limit(5),
  "parent_activity (Lina)": () => client.rpc("academy_parent_activity", { p_academy: ACADEMY, p_swimmer: LINA }),
  "parent_document_statuses (Lina)": () => client.rpc("academy_parent_document_statuses", { p_academy: ACADEMY, p_swimmer: LINA }).select("document_type,status,valid_until"),
  "best_times (Lina)": () => client.rpc("academy_best_times", { p_academy: ACADEMY, p_swimmer: LINA }).select("event_code,stroke,distance,pool_length,time_hundredths,swum_on,context,result_id,points"),
  "parent_alert_settings": () => client.rpc("academy_parent_alert_settings", { p_academy: ACADEMY }),
  "parent_notification_reads": () => client.from("parent_notification_reads").select("item_key").eq("academy_id", ACADEMY).limit(5),
  "swim_results (published)": () => client.from("swim_results").select("id,event_code,pool_length,time_hundredths,swum_on").eq("academy_id", ACADEMY).eq("swimmer_id", LINA).eq("visibility", "parent_visible").is("deleted_at", null).limit(5),
  "swimmer_skills (achieved)": () => client.from("swimmer_skills").select("skill_code,achieved_on").eq("academy_id", ACADEMY).eq("swimmer_id", LINA).eq("status", "achieved").limit(5),
  "skill_catalogue": () => client.from("skill_catalogue").select("code,level,label,sort_order").limit(5),
  "swimmer_notes (feed)": () => client.from("swimmer_notes").select("id,swimmer_id,body,published_at").eq("academy_id", ACADEMY).in("swimmer_id", [LINA, ADAM]).eq("visibility", "parent_visible").is("deleted_at", null).limit(5),
  "session_roster (feed)": () => client.from("session_roster").select("swimmer_id,attendance(status),sessions!inner(id,session_date,status,group_name_snapshot)").eq("academy_id", ACADEMY).in("swimmer_id", [LINA, ADAM]).is("withdrawn_at", null).limit(5),
  "session_roster (existing page)": () => client.from("session_roster").select("id,swimmer_id,attendance_version,withdrawn_at,attendance(status,row_version),sessions!inner(id,group_id,session_date,starts_at,ends_at,timezone,group_name_snapshot,level_snapshot,status,session_coaches(id,coach_id,coach_name_snapshot,is_primary))").eq("academy_id", ACADEMY).eq("swimmer_id", LINA).is("withdrawn_at", null).limit(5),
};
for (const [name, run] of Object.entries(checks)) {
  const { data, error } = await run();
  console.log(error ? `FAIL  ${name}: ${error.code ?? ""} ${error.message}${error.details ? " | " + error.details : ""}${error.hint ? " | " + error.hint : ""}`
    : `ok    ${name}: ${Array.isArray(data) ? data.length + " row(s)" : typeof data}`);
}
await client.auth.signOut();
