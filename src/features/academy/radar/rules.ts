// Phase 7 attendance radar: periods, rates, alerts and contact messages.
// Pure module (no server or database imports) shared by the Admin radar page and the Overview card.

export type Mark = "present" | "absent" | "excused";
export type SessionStatus = "scheduled" | "open" | "closed" | "cancelled";
export interface RadarRosterRow { swimmer_id: string; swimmer_name_snapshot: string; withdrawn_at: string | null; mark: Mark | null }
export interface RadarCoach { coach_id: string; coach_name_snapshot: string; is_primary: boolean }
export interface RadarSession {
  id: string; group_id: string; group_name_snapshot: string; session_date: string; status: SessionStatus;
  coaches: RadarCoach[]; roster: RadarRosterRow[];
}
export interface RadarSettings { consecutiveAbsences: number; minimumRate: number }
export const defaultRadarSettings: RadarSettings = { consecutiveAbsences: 2, minimumRate: 60 };
export const minimumMarkedForRate = 3;

const isoDay = /^\d{4}-\d{2}-\d{2}$/;
export function addDays(day: string, days: number): string {
  if (!isoDay.test(day)) throw new RangeError("Invalid day");
  const value = new Date(day + "T00:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
const shortDay = (day: string) => new Intl.DateTimeFormat("fr-TN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day + "T00:00:00Z"));
export const longDay = (day: string) => new Intl.DateTimeFormat("fr-TN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(day + "T00:00:00Z"));
export const monthLabel = (month: string) => new Intl.DateTimeFormat("fr-TN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(month + "-01T00:00:00Z"));

// ---------------------------------------------------------------- periods
export const periodKinds = ["week", "month", "season"] as const;
export type PeriodKind = (typeof periodKinds)[number];
export interface RadarPeriod { kind: PeriodKind; start: string; end: string; label: string }

/** Week = Monday–Sunday, month = calendar month, season = 1 September – 31 August. Dates are inclusive. */
export function radarPeriod(kind: PeriodKind, day: string): RadarPeriod {
  if (!isoDay.test(day)) throw new RangeError("Invalid day");
  if (kind === "week") {
    const weekday = (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
    const start = addDays(day, -weekday);
    return { kind, start, end: addDays(start, 6), label: "Semaine du " + longDay(start) };
  }
  if (kind === "month") {
    const start = day.slice(0, 8) + "01";
    const month = Number(day.slice(5, 7)), year = Number(day.slice(0, 4));
    const next = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
    return { kind, start, end: addDays(next, -1), label: monthLabel(day.slice(0, 7)) };
  }
  const year = Number(day.slice(0, 4)), first = Number(day.slice(5, 7)) >= 9 ? year : year - 1;
  return { kind, start: `${first}-09-01`, end: `${first + 1}-08-31`, label: `Saison ${first}–${first + 1}` };
}

// ---------------------------------------------------------------- rates
/** A session counts once it took place: open or closed, dated today or earlier. */
export const tookPlace = (session: Pick<RadarSession, "status" | "session_date">, today: string) =>
  (session.status === "open" || session.status === "closed") && session.session_date <= today;

export interface Tally { present: number; absent: number; excused: number; unmarked: number; marked: number; rate: number | null }
export const emptyTally = (): Tally => ({ present: 0, absent: 0, excused: 0, unmarked: 0, marked: 0, rate: null });
function count(tally: Tally, mark: Mark | null) {
  if (mark) { tally[mark]++; tally.marked++; } else tally.unmarked++;
  tally.rate = tally.marked ? Math.round((tally.present * 100) / tally.marked) : null;
}
/** Same rule as the Attendance register: present ÷ (present + absent + excused); no marks → null. */
export function tallyOf(marks: readonly (Mark | null)[]): Tally {
  const tally = emptyTally();
  for (const mark of marks) count(tally, mark);
  return tally;
}

export function sessionsInPeriod(sessions: readonly RadarSession[], period: RadarPeriod, today: string) {
  return sessions.filter(session => tookPlace(session, today) && session.session_date >= period.start && session.session_date <= period.end);
}
const activeRoster = (session: RadarSession) => session.roster.filter(row => !row.withdrawn_at);

export interface Breakdown { id: string; name: string; sessions: number; tally: Tally; swimmers: Map<string, { name: string; tally: Tally }> }
function add(map: Map<string, Breakdown>, id: string, name: string, session: RadarSession) {
  const entry = map.get(id) ?? { id, name, sessions: 0, tally: emptyTally(), swimmers: new Map() };
  entry.sessions++;
  for (const row of activeRoster(session)) {
    count(entry.tally, row.mark);
    const swimmer = entry.swimmers.get(row.swimmer_id) ?? { name: row.swimmer_name_snapshot, tally: emptyTally() };
    count(swimmer.tally, row.mark);
    entry.swimmers.set(row.swimmer_id, swimmer);
  }
  map.set(id, entry);
}
const sorted = (map: Map<string, Breakdown>) => [...map.values()].toSorted((a, b) => a.name.localeCompare(b.name, "fr"));

/** Per group: every session of the group. */
export function groupBreakdown(sessions: readonly RadarSession[]) {
  const map = new Map<string, Breakdown>();
  for (const session of sessions) add(map, session.group_id, session.group_name_snapshot, session);
  return sorted(map);
}
/** Per coach: every session where the coach was assigned (primary or substitute), from the session snapshot. */
export function coachBreakdown(sessions: readonly RadarSession[]) {
  const map = new Map<string, Breakdown>();
  for (const session of sessions) for (const coach of session.coaches) add(map, coach.coach_id, coach.coach_name_snapshot, session);
  return sorted(map);
}
export function academyTally(sessions: readonly RadarSession[]) {
  return tallyOf(sessions.flatMap(session => activeRoster(session).map(row => row.mark)));
}

// ---------------------------------------------------------------- alerts
export type AlertKind = "consecutive_absences" | "low_rate";
export interface FamilyAlert {
  kind: AlertKind; key: string; swimmerId: string; swimmerName: string; groups: string[]; coaches: string[];
  reason: string; lastPresent: string | null; absenceDates: string[]; month: string; tally: Tally | null;
}

interface Attendance { session: RadarSession; row: RadarRosterRow }
function historyBySwimmer(sessions: readonly RadarSession[], today: string) {
  const map = new Map<string, Attendance[]>();
  for (const session of sessions) {
    if (!tookPlace(session, today)) continue;
    for (const row of activeRoster(session)) map.set(row.swimmer_id, [...(map.get(row.swimmer_id) ?? []), { session, row }]);
  }
  for (const list of map.values()) list.sort((a, b) => b.session.session_date.localeCompare(a.session.session_date) || b.session.id.localeCompare(a.session.id));
  return map;
}

/**
 * Current absence streak, most recent first. Unmarked sessions are skipped;
 * a present or excused mark ends the streak.
 */
export function absenceStreak(history: readonly Attendance[]) {
  const absences: RadarSession[] = [];
  for (const { session, row } of history) {
    if (row.mark === null) continue;
    if (row.mark !== "absent") break;
    absences.push(session);
  }
  return absences;
}

export function familyAlerts(sessions: readonly RadarSession[], settings: RadarSettings, today: string): FamilyAlert[] {
  const month = today.slice(0, 7), alerts: FamilyAlert[] = [];
  for (const [swimmerId, history] of historyBySwimmer(sessions, today)) {
    const latest = history[0];
    const swimmerName = latest.row.swimmer_name_snapshot;
    const groups = [...new Set(history.slice(0, 1).map(item => item.session.group_name_snapshot))];
    const coaches = [...new Set(latest.session.coaches.toSorted((a, b) => Number(b.is_primary) - Number(a.is_primary)).map(coach => coach.coach_name_snapshot))];
    const lastPresent = history.find(item => item.row.mark === "present")?.session.session_date ?? null;
    const base = { swimmerId, swimmerName, groups, coaches, lastPresent, month };
    const streak = absenceStreak(history);
    if (streak.length >= settings.consecutiveAbsences) {
      const dates = streak.map(session => session.session_date).toReversed();
      alerts.push({ ...base, kind: "consecutive_absences", key: streak.at(-1)!.id, absenceDates: dates, tally: null,
        reason: `${streak.length} absences consécutives` });
    }
    const monthTally = tallyOf(history.filter(item => item.session.session_date.startsWith(month)).map(item => item.row.mark));
    if (monthTally.marked >= minimumMarkedForRate && monthTally.rate !== null && monthTally.rate < settings.minimumRate) {
      alerts.push({ ...base, kind: "low_rate", key: month, absenceDates: [], tally: monthTally,
        reason: `Assiduité ${monthTally.rate} % en ${monthLabel(month)}` });
    }
  }
  return alerts.toSorted((a, b) => a.swimmerName.localeCompare(b.swimmerName, "fr") || a.kind.localeCompare(b.kind));
}

export interface UnmarkedSession { id: string; groupId: string; group: string; date: string; coaches: string[]; unmarked: number; roster: number }
/** Sessions that took place in the period with at least one active roster entry left unmarked. */
export function unmarkedSessions(sessions: readonly RadarSession[], period: RadarPeriod, today: string): UnmarkedSession[] {
  return sessionsInPeriod(sessions, period, today).flatMap(session => {
    const roster = activeRoster(session), unmarked = roster.filter(row => row.mark === null).length;
    return unmarked ? [{ id: session.id, groupId: session.group_id, group: session.group_name_snapshot, date: session.session_date,
      coaches: session.coaches.map(coach => coach.coach_name_snapshot), unmarked, roster: roster.length }] : [];
  }).toSorted((a, b) => b.date.localeCompare(a.date) || a.group.localeCompare(b.group, "fr"));
}

// ---------------------------------------------------------------- follow-ups
export const followupStatuses = ["to_contact", "contacted", "resolved"] as const;
export type FollowupStatus = (typeof followupStatuses)[number];
export const followupLabels: Record<FollowupStatus, string> = { to_contact: "À contacter", contacted: "Contacté", resolved: "Résolu" };
export interface Followup { id: string; swimmer_id: string; alert_kind: string; alert_key: string; status: FollowupStatus; note: string | null; row_version: number; updated_by_name: string | null; updated_at: string }
export const followupViews = ["open", "resolved", "all"] as const;
export type FollowupView = (typeof followupViews)[number];

export function withFollowups<F extends Followup>(alerts: readonly FamilyAlert[], followups: readonly F[]) {
  return alerts.map(alert => {
    const followup = followups.find(item => item.swimmer_id === alert.swimmerId && item.alert_kind === alert.kind && item.alert_key === alert.key);
    return { ...alert, followup, status: (followup?.status ?? "to_contact") as FollowupStatus };
  });
}
export function visibleFollowups<T extends { status: FollowupStatus }>(rows: readonly T[], view: FollowupView) {
  return rows.filter(row => view === "all" || (view === "resolved" ? row.status === "resolved" : row.status !== "resolved"));
}

// ---------------------------------------------------------------- messages
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const list = (items: string[]) => items.length <= 1 ? items.join("") : items.slice(0, -1).join(", ") + " et " + items.at(-1);

/** Ready-to-copy French message for the family. Nothing is sent by the application. */
export function contactMessage(alert: FamilyAlert, academy: string): string {
  const child = firstName(alert.swimmerName), group = alert.groups[0] ? ` du ${alert.groups[0]}` : "";
  const body = alert.kind === "consecutive_absences"
    ? `nous avons remarqué que ${child} n’a pas pu venir aux ${alert.absenceDates.length} dernières séances${group} (${list(alert.absenceDates.map(shortDay))}). Tout va bien ?`
    : `nous avons remarqué que ${child} a été présent(e) à ${alert.tally?.present ?? 0} séance(s) sur ${alert.tally?.marked ?? 0} en ${monthLabel(alert.month)}${group}. Tout va bien ?`;
  return `Bonjour, ${body} N’hésitez pas à nous dire si vous avez besoin d’adapter son planning. L’équipe ${academy}`;
}
