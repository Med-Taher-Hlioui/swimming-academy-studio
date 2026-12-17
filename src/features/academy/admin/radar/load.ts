import "server-only";
import { attendanceMark } from "../attendance/model";
import { academyDay, allRecords } from "../management-rules";
import type { Repo } from "../view-helpers";
import {
  academyTally, addDays, defaultRadarSettings, familyAlerts, radarPeriod, sessionsInPeriod, unmarkedSessions, withFollowups,
  type PeriodKind, type RadarSession,
} from "../../radar/rules";

/** Streak alerts look back far enough to cover any realistic gap between sessions. */
const historyDays = 180;

export async function loadRadarSessions(repo: Repo, start: string, endExclusive: string): Promise<RadarSession[]> {
  const sessions = await repo.attendanceSessions(start, endExclusive);
  return sessions.map(session => ({
    id: session.id, group_id: session.group_id, group_name_snapshot: session.group_name_snapshot,
    session_date: session.session_date, status: session.status, coaches: session.coaches,
    roster: session.roster.map(row => ({
      swimmer_id: row.swimmer_id, swimmer_name_snapshot: row.swimmer_name_snapshot, withdrawn_at: row.withdrawn_at,
      mark: attendanceMark(row.attendance)?.status ?? null,
    })),
  }));
}

export async function loadRadar(repo: Repo, kind: PeriodKind, day: string) {
  const today = academyDay();
  const period = radarPeriod(kind, day);
  const lookback = addDays(today, -historyDays);
  const start = [period.start, lookback, today.slice(0, 8) + "01"].toSorted()[0];
  const end = addDays(period.end > today ? period.end : today, 1);
  const [sessions, settingsRow, followups] = await Promise.all([
    loadRadarSessions(repo, start, end), repo.radarSettings(), allRecords(repo.listFollowups),
  ]);
  const settings = settingsRow ? { consecutiveAbsences: settingsRow.consecutive_absences, minimumRate: settingsRow.minimum_rate } : defaultRadarSettings;
  const inPeriod = sessionsInPeriod(sessions, period, today);
  return {
    today, period, settings, settingsRow, inPeriod,
    alerts: withFollowups(familyAlerts(sessions, settings, today), followups),
    unmarked: unmarkedSessions(sessions, period, today),
    tally: academyTally(inPeriod),
  };
}

/** Small summary for the Overview card: current month. */
export async function radarSnapshot(repo: Repo) {
  const radar = await loadRadar(repo, "month", academyDay());
  const open = radar.alerts.filter(alert => alert.status !== "resolved");
  return {
    label: radar.period.label, rate: radar.tally.rate, unmarked: radar.unmarked.length,
    toContact: open.filter(alert => alert.status === "to_contact").length,
    swimmers: new Set(open.map(alert => alert.swimmerId)).size,
  };
}
