// Test accounts for Mehdi on the DEVELOPMENT project academy-os-dev only (synthetic academy "shark-preview-demo").
// Creates or resets the 3 sign-ins with fresh random passwords:
//   mehdiadmin@shark.com, parent@shark.com, coach@shark.com
// Academy roles and links are added separately, after this script.
// Passwords are printed here and saved to .local-dev/test-accounts.md (git-ignored). They are never written to the repo.
// Usage (PowerShell, project root, same window):
//   $env:SHARK_DEV_SECRET_KEY = "<secret key of academy-os-dev>"
//   node scripts/phase12-remote-test-accounts.mjs
import { appendFileSync, mkdirSync } from "node:fs";
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const ENDPOINT = "https://dzepxtynubzhwmcezvvp.supabase.co"; // academy-os-dev only. Never production.
const secret = process.env.SHARK_DEV_SECRET_KEY ?? "";
if (!secret.startsWith("sb_secret_")) throw new Error("Set $env:SHARK_DEV_SECRET_KEY to the academy-os-dev secret key (starts with sb_secret_).");

const words = ["Requin", "Vague", "Plage", "Dauphin", "Corail", "Marin", "Bassin", "Nageur", "Sable", "Phare", "Ecume", "Lagon", "Mouette", "Recif", "Ocean", "Perle"];
const password = () => `${[0, 1, 2].map(() => words[randomInt(words.length)]).join("-")}-${randomInt(10, 100)}!`;

const client = createClient(ENDPOINT, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: list, error: listError } = await client.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (listError) throw new Error("Could not list users on academy-os-dev (check the secret key).");

async function account(email) {
  const secretValue = password();
  const existing = list.users.find(user => user.email?.toLowerCase() === email);
  if (existing) {
    const { error } = await client.auth.admin.updateUserById(existing.id, { password: secretValue, email_confirm: true });
    if (error) throw new Error(`Could not reset ${email}.`);
  } else {
    const { data, error } = await client.auth.admin.createUser({ email, password: secretValue, email_confirm: true });
    if (error || !data.user) throw new Error(`Could not create ${email}.`);
  }
  return { email, password: secretValue };
}
const admin = await account("mehdiadmin@shark.com");
const parent = await account("parent@shark.com");
const coach = await account("coach@shark.com");

const when = new Date().toISOString().slice(0, 16).replace("T", " ");
const lines = [
  "", `## Comptes de test pour Mehdi (${when}, projet academy-os-dev / Vercel Preview)`, "",
  "| Espace | Page | E-mail | Mot de passe |", "|---|---|---|---|",
  `| Administration | /admin/login | ${admin.email} | ${admin.password} |`,
  `| Parent (Démo Nageur 01 et 02, fictifs) | /parent/login | ${parent.email} | ${parent.password} |`,
  `| Entraîneur | /coach/login | ${coach.email} | ${coach.password} |`,
  "", "Relancer le script remplace ces mots de passe par de nouveaux.", "",
];
mkdirSync(new URL("../.local-dev/", import.meta.url), { recursive: true });
appendFileSync(new URL("../.local-dev/test-accounts.md", import.meta.url), lines.join("\n"), "utf8");
console.log(lines.join("\n"));
console.log("Saved to .local-dev/test-accounts.md (git-ignored). Do NOT paste the passwords in the chat: just reply 'done'.");
