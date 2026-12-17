import "server-only";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createLocalCoachClient } from "../../../lib/supabase/local-admin";
import { workspaceCoachConfig } from "../../../lib/supabase/local-admin-config";
import { createAcademyPort } from "../backend/server";
import { academyAccess, controlled } from "../backend/access";
import { coachRepository } from "../backend/repositories";
import { AcademyError } from "../backend/validation";
import { academyDay } from "../admin/management-rules";
import type { Mark } from "../radar/rules";
import { assignedOn, isUuid, swimmersOn, type AttendanceMark, type CoachSession, type Dated, type RosterEntry, type SwimmerListRow } from "./rules";

type Client = Awaited<ReturnType<typeof createLocalCoachClient>>;
interface Reply { data: unknown; error: unknown }

/** Reads every page so a roster or list is never silently cut at 1000 rows. Rows are typed by the caller. */
async function allRows<T>(make: (from: number, to: number) => PromiseLike<Reply>): Promise<T[]> {
  return controlled(async () => {
    const result: T[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await make(offset, offset + 999);
      if (error) throw error;
      if (!Array.isArray(data)) throw new AcademyError("unavailable");
      result.push(...(data as T[]));
      if (data.length < 1000) return result;
    }
  });
}
/** A to-one embed arrives as an object; accept a one-item array too. */
function one<T>(value: T | T[] | null | undefined): T | null { return Array.isArray(value) ? value[0] ?? null : value ?? null; }

export async function coachSession() {
  await connection();
  if (!workspaceCoachConfig()) redirect("/coach/login?notice=unavailable");
  const client = await createLocalCoachClient();
  const port = createAcademyPort(client);
  const actor = await controlled(port.identity);
  if (!actor?.verified) redirect("/coach/login?notice=session");
  return { client, port, actor };
}

export interface CoachContext {
  client: Client; academy: { id: string; name: string }; membership: string; coach: { id: string; display_name: string } | null; today: string;
  repo: ReturnType<typeof coachRepository>;
}
/** Signed-in, verified, active coach membership in an active academy. Every coach page and action starts here. */
export async function coachContext(): Promise<CoachContext> {
  const { client, port, actor } = await coachSession();
  const memberships = await controlled(() => port.rows<{ academy_id: string; academies: { id: string; name: string } }>("academy_memberships",
    "academy_id,academies!academy_memberships_academy_id_fkey!inner(id,name)", { profile_id: actor.id, role: "coach", status: "active", "academies.status": "active" }, ["academy_id"], 0, 10));
  if (!memberships.length) redirect("/coach/login?notice=role");
  const academy = memberships[0].academies;
  let membership: string;
  try { membership = (await academyAccess(port, academy.id, "coach")).membership; }
  catch (e) {
    if (e instanceof AcademyError && e.code === "unauthenticated") redirect("/coach/login?notice=session");
    if (e instanceof AcademyError && e.code === "forbidden") redirect("/coach/login?notice=role");
    throw e;
  }
  const [coach] = await controlled(() => port.rows<{ id: string; display_name: string }>("coaches", "id,display_name",
    { academy_id: academy.id, membership_id: membership, archived_at: null }, ["id"], 0, 1));
  return { client, academy, membership, coach: coach ?? null, today: academyDay(), repo: coachRepository(port, academy.id) };
}

type RosterRow = Omit<RosterEntry, "mark"> & { attendance: { status: AttendanceMark }[] | { status: AttendanceMark } | null };
type SessionRow = Omit<CoachSession, "roster"> & { session_roster: RosterRow[] };
const sessionColumns = "id,session_date,starts_at,group_name_snapshot,status,row_version,session_roster(id,swimmer_id,swimmer_name_snapshot,withdrawn_at,attendance_version,attendance(status))";
function toSession(row: SessionRow): CoachSession {
  const { session_roster, ...session } = row;
  return { ...session, roster: session_roster.map(({ attendance, ...entry }) => ({ ...entry,
    mark: (Array.isArray(attendance) ? attendance[0]?.status : attendance?.status) ?? null }))
    .sort((a, b) => a.swimmer_name_snapshot.localeCompare(b.swimmer_name_snapshot, "fr")) };
}

/** Sessions the coach runs (row security: coach_session) from a week ago to today. */
export async function recentSessions(context: CoachContext, from: string) {
  const rows = await allRows<SessionRow>((start, end) => context.client.from("sessions").select(sessionColumns)
    .eq("academy_id", context.academy.id).gte("session_date", from).lte("session_date", context.today).order("session_date").order("id").range(start, end));
  return rows.map(toSession);
}
export async function sessionById(context: CoachContext, id: string) {
  if (!isUuid(id)) notFound();
  const rows = await allRows<SessionRow>((start, end) => context.client.from("sessions").select(sessionColumns)
    .eq("academy_id", context.academy.id).eq("id", id.toLowerCase()).range(start, end));
  if (!rows[0]) notFound();
  return toSession(rows[0]);
}

/** My swimmers today: current group assignments of my current groups (date-effective on both sides). */
export async function mySwimmers(context: CoachContext): Promise<SwimmerListRow[]> {
  if (!context.coach) return [];
  const today = context.today;
  const groups = await allRows<Dated & { group_id: string; groups: { id: string; name: string } | { id: string; name: string }[] | null }>((start, end) =>
    context.client.from("group_coaches").select("group_id,valid_from,valid_until,cancelled_at,groups!inner(id,name)").eq("academy_id", context.academy.id)
      .eq("coach_id", context.coach!.id).is("cancelled_at", null).lte("valid_from", today).or(`valid_until.is.null,valid_until.gt.${today}`).range(start, end));
  const groupIds = [...new Set(groups.filter(row => assignedOn(row, today)).map(row => row.group_id))];
  if (!groupIds.length) return [];
  const names = new Map(groups.map(row => [row.group_id, one(row.groups)?.name ?? ""]));
  type Swimmer = { id: string; display_name: string; level: string; archived_at: string | null };
  const rows = await allRows<Dated & { group_id: string; swimmer_id: string; swimmers: Swimmer | Swimmer[] | null }>((start, end) =>
    context.client.from("group_swimmers").select("group_id,swimmer_id,valid_from,valid_until,cancelled_at,swimmers!inner(id,display_name,level,archived_at)")
      .eq("academy_id", context.academy.id).in("group_id", groupIds).is("cancelled_at", null).lte("valid_from", today)
      .or(`valid_until.is.null,valid_until.gt.${today}`).range(start, end));
  // The query already filters by date; the pure rule re-checks it so a wider query can never widen the list.
  const seen = new Map<string, SwimmerListRow>();
  for (const row of swimmersOn(groups, rows, today)) {
    const swimmer = one(row.swimmers);
    if (!swimmer || swimmer.archived_at) continue;
    const existing = seen.get(swimmer.id), group = names.get(row.group_id) ?? "";
    seen.set(swimmer.id, existing ? { ...existing, group_name: [existing.group_name, group].filter(Boolean).join(", ") }
      : { id: swimmer.id, display_name: swimmer.display_name, level: swimmer.level, group_name: group });
  }
  return [...seen.values()];
}

export interface SkillItem { code: string; level: string; label: string; sort_order: number }
/** Everything the swimmer profile shows. A swimmer outside my groups is "introuvable" (row security returns nothing). */
export async function swimmerProfile(context: CoachContext, id: string) {
  if (!isUuid(id)) notFound();
  const swimmerId = id.toLowerCase();
  const { data: swimmer, error } = await context.client.from("swimmers").select("id,display_name,level,archived_at")
    .eq("academy_id", context.academy.id).eq("id", swimmerId).maybeSingle();
  if (error) throw new AcademyError("unavailable");
  if (!swimmer || swimmer.archived_at) notFound();
  const [bestTimes, results, skills, catalogue, notes, marks] = await Promise.all([
    context.repo.bestTimes(swimmerId),
    allRows<{ id: string; event_code: string; pool_length: number; time_hundredths: number; swum_on: string; context: "training" | "time_trial" | "competition";
      competition_name: string | null; visibility: "internal" | "parent_visible"; row_version: number }>((start, end) => context.client.from("swim_results")
      .select("id,event_code,pool_length,time_hundredths,swum_on,context,competition_name,visibility,row_version").eq("academy_id", context.academy.id)
      .eq("swimmer_id", swimmerId).is("deleted_at", null).order("swum_on", { ascending: false }).order("id").range(start, end)),
    allRows<{ id: string; skill_code: string; status: "not_started" | "working_on" | "achieved"; achieved_on: string | null; row_version: number }>((start, end) =>
      context.client.from("swimmer_skills").select("id,skill_code,status,achieved_on,row_version").eq("academy_id", context.academy.id).eq("swimmer_id", swimmerId).range(start, end)),
    allRows<SkillItem>((start, end) => context.client.from("skill_catalogue").select("code,level,label,sort_order").order("sort_order").range(start, end)),
    swimmerNotes(context, swimmerId),
    // Same embedding as the Parent workspace: attendance hangs off the roster row, not the session.
    allRows<{ attendance: { status: Mark }[] | { status: Mark } | null; sessions: { session_date: string; status: string } | { session_date: string; status: string }[] | null }>((start, end) =>
      context.client.from("session_roster").select("attendance(status),sessions!inner(session_date,status)").eq("academy_id", context.academy.id)
        .eq("swimmer_id", swimmerId).is("withdrawn_at", null).order("id").range(start, end)),
  ]);
  return { swimmer, bestTimes, results, skills, catalogue, notes,
    marks: marks.flatMap(row => { const session = one(row.sessions); return session ? [{ session_date: session.session_date, session_status: session.status,
      status: one(row.attendance)?.status ?? null }] : []; }) };
}

export interface NoteRow { id: string; swimmer_id: string; body: string; visibility: "internal" | "parent_visible"; author_membership_id: string;
  published_at: string | null; deleted_at: string | null; row_version: number; created_at: string; swimmers?: { display_name: string } | null }
const noteColumns = "id,swimmer_id,body,visibility,author_membership_id,published_at,deleted_at,row_version,created_at";
export function swimmerNotes(context: CoachContext, swimmerId: string) {
  return allRows<NoteRow>((start, end) => context.client.from("swimmer_notes").select(noteColumns).eq("academy_id", context.academy.id)
    .eq("swimmer_id", swimmerId).is("deleted_at", null).order("created_at", { ascending: false }).order("id").range(start, end));
}
/** Notes I wrote, newest first, limited to swimmers I can still see. */
export function myNotes(context: CoachContext) {
  return allRows<NoteRow>((start, end) => context.client.from("swimmer_notes").select(noteColumns + ",swimmers!inner(display_name)")
    .eq("academy_id", context.academy.id).eq("author_membership_id", context.membership).is("deleted_at", null)
    .order("created_at", { ascending: false }).order("id").range(start, end));
}
