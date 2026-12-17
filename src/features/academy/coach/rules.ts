// Phase 9 Coach workspace: pure rules shared by pages, actions and tests (no server imports).
import { parseSwimTime, eventCodes, poolLengths, type ResultContext } from "../performance/rules";
import { radarPeriod, tallyOf, type Mark } from "../radar/rules";

export const coachSections = [
  { id: "today", label: "Aujourd’hui", href: "/coach" },
  { id: "swimmers", label: "Mes nageurs", href: "/coach/swimmers" },
  { id: "times", label: "Chronos", href: "/coach/times" },
  { id: "notes", label: "Notes", href: "/coach/notes" },
] as const;
export type CoachSection = (typeof coachSections)[number]["id"];

export const attendanceMarks = ["present", "absent", "excused"] as const;
export type AttendanceMark = (typeof attendanceMarks)[number];
export const markLabels: Record<AttendanceMark, string> = { present: "Présent", absent: "Absent", excused: "Excusé" };
export const levelLabels: Record<string, string> = { beginner: "Débutant", developing: "Intermédiaire", advanced: "Avancé" };
export const sessionStatusLabels: Record<string, string> = { scheduled: "À venir", open: "Ouverte", closed: "Clôturée", cancelled: "Annulée" };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && uuidPattern.test(value);

export interface RosterEntry { id: string; swimmer_id: string; swimmer_name_snapshot: string; withdrawn_at: string | null; attendance_version: number; mark: AttendanceMark | null }
export interface CoachSession { id: string; session_date: string; starts_at: string | null; group_name_snapshot: string; status: string; row_version: number; roster: RosterEntry[] }

const active = (roster: readonly RosterEntry[]) => roster.filter(entry => entry.withdrawn_at === null);
export function rosterProgress(roster: readonly RosterEntry[]) {
  const current = active(roster);
  return { marked: current.filter(entry => entry.mark !== null).length, total: current.length };
}
/** "Tous présents": only swimmers still unmarked; corrections already made are never overwritten. */
export function allPresentPlan(roster: readonly RosterEntry[]) {
  return active(roster).filter(entry => entry.mark === null).map(entry => ({ swimmerId: entry.swimmer_id, version: entry.attendance_version }));
}
/** Today's sessions in start order; cancelled sessions are left out. */
export function todaySessions(sessions: readonly CoachSession[], today: string) {
  return sessions.filter(session => session.session_date === today && session.status !== "cancelled")
    .sort((a, b) => (a.starts_at ?? "").localeCompare(b.starts_at ?? "") || a.group_name_snapshot.localeCompare(b.group_name_snapshot, "fr"));
}
/** Past sessions of the last 7 days that took place and still have an active swimmer without a mark. */
export function pendingSessions(sessions: readonly CoachSession[], today: string) {
  const start = shiftDay(today, -7);
  return sessions.filter(session => session.session_date >= start && session.session_date < today && (session.status === "open" || session.status === "closed")
    && rosterProgress(session.roster).marked < rosterProgress(session.roster).total)
    .sort((a, b) => b.session_date.localeCompare(a.session_date));
}
/** The single main action on a session card. */
export function sessionAction(session: Pick<CoachSession, "status" | "session_date">, today: string) {
  if (session.status === "cancelled") return null;
  if (session.status === "scheduled") return session.session_date === today ? "open_and_mark" : null;
  return "mark";
}
export function shiftDay(day: string, days: number) {
  const value = new Date(day + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export interface Dated { valid_from: string; valid_until: string | null; cancelled_at: string | null }
/** An assignment counts on a day when it has started and its end date (excluded) is later. Same rule as the database. */
export function assignedOn(row: Dated, day: string) {
  return row.cancelled_at === null && row.valid_from <= day && (row.valid_until === null || day < row.valid_until);
}
/** My swimmers on a day: swimmers assigned that day to a group I am assigned to that day. */
export function swimmersOn<T extends Dated & { group_id: string; swimmer_id: string }>(myGroups: readonly (Dated & { group_id: string })[], swimmers: readonly T[], day: string) {
  const groups = new Set(myGroups.filter(row => assignedOn(row, day)).map(row => row.group_id));
  return swimmers.filter(row => groups.has(row.group_id) && assignedOn(row, day));
}

export interface SwimmerListRow { id: string; display_name: string; level: string; group_name: string }
/** Search ignores case and accents; unknown levels fall back to "all". */
export function swimmerFilters(query: { q?: unknown; level?: unknown }) {
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const level = typeof query.level === "string" && Object.hasOwn(levelLabels, query.level) ? query.level : "";
  return { q, level };
}
const fold = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr");
export function filterSwimmers(rows: readonly SwimmerListRow[], filters: { q: string; level: string }) {
  const needle = fold(filters.q);
  return rows.filter(row => (!filters.level || row.level === filters.level) && (!needle || fold(row.display_name).includes(needle)))
    .sort((a, b) => a.display_name.localeCompare(b.display_name, "fr"));
}

/** Attendance over the coach's own sessions this season (September–August): present ÷ marked. */
export function seasonAttendance(marks: readonly { session_date: string; session_status: string; status: Mark | null }[], today: string) {
  const period = radarPeriod("season", today);
  return tallyOf(marks.filter(mark => mark.session_status !== "cancelled" && mark.session_date >= period.start && mark.session_date <= today).map(mark => mark.status));
}

export interface ResultPoint { swum_on: string; time_hundredths: number; context: ResultContext }
/** Points for the progress chart: oldest left, faster times higher, best time flagged. */
export function progressPoints(results: readonly ResultPoint[], width = 320, height = 140, padding = 16) {
  const sorted = [...results].sort((a, b) => a.swum_on.localeCompare(b.swum_on) || a.time_hundredths - b.time_hundredths);
  if (!sorted.length) return [];
  const times = sorted.map(item => item.time_hundredths), fastest = Math.min(...times), slowest = Math.max(...times);
  const span = slowest - fastest || 1, step = sorted.length > 1 ? (width - padding * 2) / (sorted.length - 1) : 0;
  let bestMarked = false;
  return sorted.map((item, index) => {
    const best = !bestMarked && item.time_hundredths === fastest;
    if (best) bestMarked = true;
    return { ...item, x: Math.round(sorted.length > 1 ? padding + index * step : width / 2),
      y: Math.round(slowest === fastest ? height / 2 : padding + ((item.time_hundredths - fastest) / span) * (height - padding * 2)), best };
  });
}

export const timeModes = { session: { label: "Séance", context: "training" }, trial: { label: "Chrono", context: "time_trial" } } as const;
export type TimeMode = keyof typeof timeModes;
/** Reads the Chronos form: one shared event, pool, date and mode; one time per ticked swimmer. */
export function timeBatchFromForm(form: { get(name: string): unknown; getAll(name: string): unknown[] }) {
  const mode = form.get("mode") === "trial" ? "trial" : "session";
  const event = form.get("event"), pool = Number(form.get("pool")), swumOn = form.get("swumOn");
  const errors: string[] = [];
  if (typeof event !== "string" || !eventCodes.includes(event)) errors.push("Choisissez une épreuve.");
  if (!(poolLengths as readonly number[]).includes(pool)) errors.push("Choisissez la longueur du bassin.");
  if (event === "4N-100" && pool !== 25) errors.push("Le 100 m 4 nages se nage uniquement en bassin de 25 m.");
  if (typeof swumOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(swumOn)) errors.push("Choisissez une date.");
  const rows = form.getAll("swimmer").filter(isUuid).map(swimmerId => {
    const text = form.get("time-" + swimmerId);
    const time = typeof text === "string" ? parseSwimTime(text) : null;
    return { swimmerId, text: typeof text === "string" ? text : "", time };
  });
  if (!rows.length) errors.push("Cochez au moins un nageur.");
  return { mode, context: timeModes[mode].context, event: typeof event === "string" ? event : "", pool, swumOn: typeof swumOn === "string" ? swumOn : "", rows, errors,
    invalid: rows.filter(row => row.time === null).map(row => row.swimmerId) };
}

export interface CoachNote { id: string; author_membership_id: string; visibility: "internal" | "parent_visible"; deleted_at: string | null; row_version: number }
/** Mirrors the database rule: only the author publishes, and only an internal note. */
export function canPublishNote(note: CoachNote, membership: string) {
  return note.deleted_at === null && note.visibility === "internal" && note.author_membership_id === membership;
}
export const noteFilters = ["all", "internal", "parent_visible"] as const;
export type NoteFilter = (typeof noteFilters)[number];
export const noteFilterLabels: Record<NoteFilter, string> = { all: "Toutes", internal: "Internes", parent_visible: "Publiées" };
export function noteFilter(value: unknown): NoteFilter {
  return typeof value === "string" && (noteFilters as readonly string[]).includes(value) ? value as NoteFilter : "all";
}
export function publishConfirmation(swimmerName: string) {
  return `Cette note sera visible par la famille de ${swimmerName}.`;
}
/** Note form: "internal" saves only; "publish" saves then publishes, and needs the confirmation box. */
export function noteIntent(form: { get(name: string): unknown }) {
  const intent = form.get("intent") === "publish" ? "publish" : "internal";
  return { intent, confirmed: intent === "internal" || form.get("confirm") === "on" } as const;
}
