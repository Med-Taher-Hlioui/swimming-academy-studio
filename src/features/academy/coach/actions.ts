"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { createLocalCoachClient } from "../../../lib/supabase/local-admin";
import { workspaceCoachConfig, workspaceCookies } from "../../../lib/supabase/local-admin-config";
import { AcademyError } from "../backend/validation";
import { invitationToken } from "../parent/rules";
import { coachContext } from "./access";
import { allPresentPlan, attendanceMarks, isUuid, noteIntent, timeBatchFromForm, type RosterEntry } from "./rules";

export type ActionState = { ok?: string; error?: string; failed?: string[] };

/** French message for a refused write; never echoes database details. */
function failure(error: unknown) {
  const code = error instanceof AcademyError ? error.code : "unavailable";
  return code === "conflict" ? "Cet élément vient d’être modifié. Rechargez la page et réessayez."
    : code === "forbidden" ? "Cette action n’est pas autorisée pour votre compte."
    : code === "invalid_input" ? "Vérifiez les informations saisies."
    : code === "unauthenticated" ? "Votre session a expiré. Reconnectez-vous."
    : "Le service est momentanément indisponible. Réessayez.";
}

export async function coachSignIn(form: FormData) {
  const invite = form.get("intent") === "invite";
  if (!workspaceCoachConfig()) redirect("/coach/login?notice=unavailable");
  let valid = false;
  try {
    const email = form.get("email"), password = form.get("password");
    if (typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
      typeof password === "string" && password.length > 0 && password.length <= 256) {
      const client = await createLocalCoachClient();
      const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      valid = !error && !!data.user?.email_confirmed_at && !data.user.is_anonymous;
      if (!valid && data.session) await client.auth.signOut({ scope: "local" });
    }
  } catch { /* Never log credentials or provider errors. */ }
  redirect(valid ? (invite ? "/coach/invite" : "/coach") : "/coach/login?notice=credentials" + (invite ? "&intent=invite" : ""));
}

export async function coachSignOut() {
  if (workspaceCoachConfig()) {
    try { const client = await createLocalCoachClient(); await client.auth.signOut({ scope: "local" }); } catch { /* Clear browser state below. */ }
  }
  const options = workspaceCookies("coach"), store = await cookies();
  for (const { name } of store.getAll()) {
    if (name === options.name || name.startsWith(options.name + ".") || name.startsWith(options.name + "-")) store.set(name, "", { ...options, maxAge: 0 });
  }
  redirect("/coach/login?notice=signedout");
}

export async function acceptCoachInvitation(form: FormData) {
  if (!workspaceCoachConfig()) redirect("/coach/login?notice=unavailable");
  const token = form.get("token");
  if (!invitationToken(token)) redirect("/coach/invite?notice=invite");
  const client = await createLocalCoachClient();
  const { data } = await client.auth.getUser();
  if (!data.user?.email_confirmed_at || data.user.is_anonymous) redirect("/coach/login?intent=invite&notice=session");
  let accepted = false;
  try { const result = await client.rpc("academy_accept_coach_invitation", { p_token: token }); accepted = !result.error && isUuid(result.data); }
  catch { /* Invalid, expired, used and wrong-recipient tokens share one message. */ }
  redirect(accepted ? "/coach?notice=welcome" : "/coach/invite?notice=invite");
}

/** "Faire l'appel": opens today's scheduled session, then goes to the roster. */
export async function openAndMark(form: FormData) {
  const sessionId = form.get("session");
  if (!isUuid(sessionId)) redirect("/coach");
  const context = await coachContext();
  if (form.get("status") === "scheduled") {
    try { await context.repo.setSessionStatus({ sessionId, status: "open", version: Number(form.get("version")) }); }
    catch (error) {
      // Someone else may have opened it a moment ago: the roster page shows the current state either way.
      if (!(error instanceof AcademyError && error.code === "conflict")) redirect("/coach?notice=open");
    }
  }
  redirect(`/coach/sessions/${sessionId}`);
}

export async function closeSession(form: FormData) {
  const sessionId = form.get("session");
  if (!isUuid(sessionId)) redirect("/coach");
  const context = await coachContext();
  try { await context.repo.setSessionStatus({ sessionId, status: "closed", version: Number(form.get("version")) }); }
  catch { redirect(`/coach/sessions/${sessionId}?notice=close`); }
  redirect("/coach?notice=closed");
}

export type MarkResult = { ok: true; status: string | null; version: number } | { ok: false; error: string };
/** One tap on the roster. Called from the client board; the request id makes a retried tap harmless. */
export async function markAttendance(input: { sessionId: string; swimmerId: string; status: string | null; version: number; requestId: string }): Promise<MarkResult> {
  try {
    if (input.status !== null && !(attendanceMarks as readonly string[]).includes(input.status)) throw new AcademyError("invalid_input", "status");
    const context = await coachContext();
    const result = await context.repo.markAttendance(input);
    return { ok: true, status: result.status, version: result.version ?? input.version };
  } catch (error) { return { ok: false, error: failure(error) }; }
}

/** "Tous présents": marks every still-unmarked swimmer present; a refused row is reported, the rest are kept. */
export async function markAllPresent(sessionId: string, roster: RosterEntry[]): Promise<{ saved: { swimmerId: string; version: number }[]; failed: string[] }> {
  const saved: { swimmerId: string; version: number }[] = [], failed: string[] = [];
  if (!isUuid(sessionId)) return { saved, failed: roster.map(entry => entry.swimmer_id) };
  const context = await coachContext();
  for (const row of allPresentPlan(roster)) {
    try {
      const result = await context.repo.markAttendance({ sessionId, swimmerId: row.swimmerId, status: "present", version: row.version, requestId: crypto.randomUUID() });
      saved.push({ swimmerId: row.swimmerId, version: result.version ?? row.version + 1 });
    } catch { failed.push(row.swimmerId); }
  }
  return { saved, failed };
}

/** Chronos: one event for several swimmers. Valid rows are saved; invalid or refused rows stay on screen. */
export async function recordTimes(_previous: ActionState, form: FormData): Promise<ActionState> {
  const batch = timeBatchFromForm(form);
  if (batch.errors.length) return { error: batch.errors.join(" ") };
  if (batch.invalid.length) return { error: "Certains temps ne sont pas lisibles (exemple : 1:05.32 ou 32,40).", failed: batch.invalid };
  const context = await coachContext();
  const failed: string[] = [];
  let saved = 0;
  for (const row of batch.rows) {
    try {
      await context.repo.recordSwimResult({ swimmerId: row.swimmerId, event: batch.event, pool: batch.pool, time: row.time, swumOn: batch.swumOn, context: batch.context });
      saved++;
    } catch { failed.push(row.swimmerId); }
  }
  refresh();
  return failed.length ? { ok: saved ? `${saved} temps enregistré${saved > 1 ? "s" : ""}.` : undefined, error: "Certains temps n’ont pas pu être enregistrés.", failed }
    : { ok: `${saved} temps enregistré${saved > 1 ? "s" : ""}. Ils restent internes jusqu’à leur publication.` };
}

export async function publishTime(form: FormData) {
  const swimmer = form.get("swimmer");
  const context = await coachContext();
  let notice = "published";
  try { await context.repo.publishSwimResult({ id: form.get("result"), version: Number(form.get("version")), visible: form.get("visible") === "true" }); }
  catch { notice = "failed"; }
  redirect(isUuid(swimmer) ? `/coach/swimmers/${swimmer}?notice=${notice}#temps` : "/coach/swimmers");
}

export async function setSkill(form: FormData) {
  const swimmer = form.get("swimmer");
  const context = await coachContext();
  const status = form.get("status");
  let notice = "skill";
  try {
    await context.repo.setSwimmerSkill({ swimmerId: swimmer, skill: form.get("skill"), status,
      achievedOn: status === "achieved" ? (form.get("achievedOn") || context.today) : null,
      version: form.get("version") ? Number(form.get("version")) : null });
  } catch { notice = "failed"; }
  redirect(isUuid(swimmer) ? `/coach/swimmers/${swimmer}?notice=${notice}#competences` : "/coach/swimmers");
}

/** Notes: "internal" saves only. "publish" saves then publishes, and only with the confirmation box ticked. */
export async function saveNote(_previous: ActionState, form: FormData): Promise<ActionState> {
  const { intent, confirmed } = noteIntent(form);
  if (!confirmed) return { error: "Cochez la confirmation pour publier la note à la famille." };
  const context = await coachContext();
  let id: string;
  try { id = await context.repo.saveNote({ swimmerId: form.get("swimmer"), body: form.get("body") }); }
  catch (error) { return { error: failure(error) }; }
  if (intent === "publish") {
    try { await context.repo.publishNote({ id, version: 1 }); }
    catch { refresh(); return { error: "La note est enregistrée en interne mais n’a pas pu être publiée." }; }
  }
  refresh();
  return { ok: intent === "publish" ? "Note publiée : la famille peut la lire." : "Note enregistrée en interne (équipe uniquement)." };
}

/** Publishing an existing internal note: explicit, confirmed action. */
export async function publishNote(_previous: ActionState, form: FormData): Promise<ActionState> {
  if (form.get("confirm") !== "on") return { error: "Cochez la confirmation pour publier la note à la famille." };
  const context = await coachContext();
  try { await context.repo.publishNote({ id: form.get("note"), version: Number(form.get("version")) }); }
  catch (error) { return { error: failure(error) }; }
  refresh();
  return { ok: "Note publiée : la famille peut la lire." };
}
