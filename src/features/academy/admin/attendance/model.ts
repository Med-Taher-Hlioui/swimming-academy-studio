import type { AttendanceMark, AttendanceStatus, AttendanceRevision, SwimmerAssignment, SessionRow, SessionRosterRow } from "../../backend/contracts";
import { academyDay, assignedOn } from "../management-rules";

export const attendanceLabels: Record<AttendanceStatus | "unmarked", string> = {
  present: "Présent", absent: "Absent", excused: "Excusé", unmarked: "Non renseigné",
};
export const sessionLabels = { scheduled: "Planifiée", open: "Ouverte", closed: "Terminée", cancelled: "Annulée" } as const;
export const attendanceOptions = [["blank", "Non renseigné"], ["present", "Présent"], ["absent", "Absent"], ["excused", "Excusé"]] as const;

export function attendanceMark(value: SessionRosterRow["attendance"]): AttendanceMark | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

export function attendancePeriod(query: Record<string, string | string[] | undefined>, now = new Date()) {
  const today = academyDay(now);
  const month = typeof query.month === "string" && /^(?:[1-9]|1[0-2])$/.test(query.month) ? Number(query.month) : Number(today.slice(5, 7));
  const year = typeof query.year === "string" && /^[1-9][0-9]{3}$/.test(query.year) && query.year !== "9999" ? Number(query.year) : Number(today.slice(0, 4));
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const end = `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.parse(`${end}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
  const defaultDay = today < start ? start : today < end ? today : lastDay;
  const day = typeof query.day === "string" && validDay(query.day) && query.day >= start && query.day < end ? query.day : defaultDay;
  let rangeStart = typeof query.rangeStart === "string" && validDay(query.rangeStart) ? query.rangeStart : start;
  let rangeEnd = typeof query.rangeEnd === "string" && validDay(query.rangeEnd) ? query.rangeEnd : lastDay;
  const rangeLength = (Date.parse(`${rangeEnd}T00:00:00Z`) - Date.parse(`${rangeStart}T00:00:00Z`)) / 86400000;
  if (rangeStart > rangeEnd || rangeLength > 366) { rangeStart = start; rangeEnd = lastDay; }
  const rangeEndExclusive = new Date(Date.parse(`${rangeEnd}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  return { today, month, year, start, end, day, rangeStart, rangeEnd, rangeEndExclusive, label: new Intl.DateTimeFormat("fr-TN", { month: "long", year: "numeric", timeZone: "Africa/Tunis" }).format(new Date(`${start}T12:00:00+01:00`)) };
}

export function validDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export type AttendanceSession = SessionRow & { coaches: { coach_id: string; coach_name_snapshot: string; is_primary: boolean }[]; roster: SessionRosterRow[] };
export type AttendanceFilters = { group: string; coach: string; sessionStatus: string; attendanceStatus: string; search: string };

export function filterSessions(sessions: AttendanceSession[], filters: AttendanceFilters) {
  const term = filters.search.trim().toLocaleLowerCase("fr");
  return sessions.filter(session => {
    if (filters.group && session.group_id !== filters.group) return false;
    if (filters.coach && !session.coaches.some(coach => coach.coach_id === filters.coach)) return false;
    if (filters.sessionStatus && session.status !== filters.sessionStatus) return false;
    if (filters.attendanceStatus && !session.roster.some(row => !row.withdrawn_at && (() => {
      const status = attendanceMark(row.attendance)?.status ?? "unmarked";
      return status === filters.attendanceStatus;
    })())) return false;
    if (term && !session.roster.some(row => row.swimmer_name_snapshot.toLocaleLowerCase("fr").includes(term))) return false;
    return true;
  });
}

export function attendanceSummary(sessions: AttendanceSession[]) {
  const summary = { sessions: 0, scheduled: 0, open: 0, closed: 0, cancelled: 0, eligible: 0, present: 0, absent: 0, excused: 0, unmarked: 0, rate: null as number | null };
  for (const session of sessions) {
    summary[session.status] += 1;
    if (session.status === "cancelled") continue;
    summary.sessions += 1;
    for (const row of session.roster) {
      if (row.withdrawn_at) continue;
      summary.eligible += 1;
      const status = attendanceMark(row.attendance)?.status ?? "unmarked";
      summary[status] += 1;
    }
  }
  const marked = summary.present + summary.absent + summary.excused;
  summary.rate = marked ? Math.round(summary.present / marked * 100) : null;
  return summary;
}

export function rosterEligibility(row: SessionRosterRow, day: string, assignments: SwimmerAssignment[]) {
  const assignment = row.group_swimmer_id ? assignments.find(item => item.id === row.group_swimmer_id && item.group_id === row.group_id) : undefined;
  const assigned = assignment ? assignedOn(assignment, day) : assignments.some(item => item.group_id === row.group_id && item.swimmer_id === row.swimmer_id && assignedOn(item, day));
  return { assigned, source: row.roster_source, reason: assigned ? null : row.roster_source === "group" ? "L’affectation de groupe n’était pas effective à cette date." : "Ajout manuel/importé : nageur non affecté à ce groupe à la date de la séance." };
}

export function missingRosterAssignments(session: AttendanceSession, assignments: SwimmerAssignment[]) {
  const existing = new Set(session.roster.filter(row => !row.withdrawn_at).map(row => row.swimmer_id));
  return assignments.filter(row => row.group_id === session.group_id && assignedOn(row, session.session_date) && !existing.has(row.swimmer_id));
}

export function attendanceHistoryLabel(revision: AttendanceRevision) {
  return `${attendanceLabels[revision.previous_status ?? "unmarked"]} → ${attendanceLabels[revision.new_status ?? "unmarked"]}`;
}

export function paginate<T>(items: T[], page: number, pageSize = 12) {
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: items.slice((current - 1) * pageSize, current * pageSize), page: current, pages, total: items.length };
}
