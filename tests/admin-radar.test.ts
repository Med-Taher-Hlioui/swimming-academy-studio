import assert from "node:assert/strict";
import { test } from "node:test";
import type { AcademyPort, Filters } from "../src/features/academy/backend/access";
import { adminRepository } from "../src/features/academy/backend/repositories";
import {
  academyTally, coachBreakdown, contactMessage, defaultRadarSettings, familyAlerts, groupBreakdown, radarPeriod, sessionsInPeriod,
  tallyOf, unmarkedSessions, visibleFollowups, withFollowups, type Mark, type RadarSession, type SessionStatus,
} from "../src/features/academy/radar/rules";

const TODAY = "2026-12-12";
const A = "aaaaaaaa-0000-4000-8000-000000000001", USER = "cccccccc-0000-4000-8000-000000000003";
const CHILD = "dddddddd-0000-4000-8000-000000000004", MEMBERSHIP = "eeeeeeee-0000-4000-8000-000000000005";
const coach = (id: string, primary = true) => ({ coach_id: id, coach_name_snapshot: "Coach " + id, is_primary: primary });
let counter = 0;
function session(date: string, marks: Record<string, Mark | null>, { status = "closed" as SessionStatus, group = "g1", coaches = [coach("c1")], withdrawn = [] as string[] } = {}): RadarSession {
  counter++;
  return {
    id: `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`, group_id: group, group_name_snapshot: "Groupe " + group, session_date: date, status, coaches,
    roster: Object.entries(marks).map(([swimmer, mark]) => ({ swimmer_id: swimmer, swimmer_name_snapshot: "Nageur " + swimmer, withdrawn_at: withdrawn.includes(swimmer) ? "2026-12-01T10:00:00Z" : null, mark })),
  };
}

function fake() {
  const calls: { name: string; filters: Filters; columns?: string }[] = [];
  const port: AcademyPort = {
    identity: async () => ({ id: USER, verified: true }),
    async rows<T>(name: string, columns: string, filters: Filters) {
      calls.push({ name, filters, columns });
      const values = name === "academy_memberships"
        ? filters.academy_id === A && filters.profile_id === USER && filters.role === "admin" && filters.status === "active" ? [{ id: MEMBERSHIP }] : []
        : name === "academies" && filters.id === A ? [{ id: A }] : [];
      return values as T[];
    },
    async count(name, filters) { calls.push({ name, filters }); return 0; },
    async rpc<T>(name: string, filters: Filters, columns?: string) { calls.push({ name, filters, columns }); return CHILD as T; },
  };
  return { port, calls };
}

test("periods: Monday–Sunday weeks, calendar months, September–August seasons", () => {
  assert.deepEqual([radarPeriod("week", TODAY).start, radarPeriod("week", TODAY).end], ["2026-12-07", "2026-12-13"]);
  assert.deepEqual([radarPeriod("week", "2026-12-07").start, radarPeriod("week", "2026-12-13").start], ["2026-12-07", "2026-12-07"]);
  assert.deepEqual([radarPeriod("month", "2026-02-10").start, radarPeriod("month", "2026-02-10").end], ["2026-02-01", "2026-02-28"]);
  assert.deepEqual([radarPeriod("month", TODAY).end], ["2026-12-31"]);
  assert.deepEqual([radarPeriod("season", TODAY).start, radarPeriod("season", TODAY).end], ["2026-09-01", "2027-08-31"]);
  assert.deepEqual([radarPeriod("season", "2027-03-15").start, radarPeriod("season", "2026-08-31").start], ["2026-09-01", "2025-09-01"]);
  assert.equal(radarPeriod("season", TODAY).label, "Saison 2026–2027");
});

test("rates match the register: present ÷ marked, unmarked excluded, no marks → null", () => {
  assert.deepEqual(tallyOf(["present", "absent", "excused", null]), { present: 1, absent: 1, excused: 1, unmarked: 1, marked: 3, rate: 33 });
  assert.equal(tallyOf([null, null]).rate, null);
  assert.equal(tallyOf([]).rate, null);
});

test("only sessions that took place count; withdrawn swimmers are excluded", () => {
  const sessions = [
    session("2026-12-10", { s1: "present", s2: "absent" }, { withdrawn: ["s2"] }),
    session("2026-12-11", { s1: "absent" }, { status: "cancelled" }),
    session("2026-12-11", { s1: null }, { status: "scheduled" }),
    session("2026-12-14", { s1: "absent" }, { status: "open" }),
  ];
  const inMonth = sessionsInPeriod(sessions, radarPeriod("month", TODAY), TODAY);
  assert.equal(inMonth.length, 1);
  assert.deepEqual(academyTally(inMonth), { present: 1, absent: 0, excused: 0, unmarked: 0, marked: 1, rate: 100 });
});

test("per-coach totals include substitutes; per-group totals follow the session group", () => {
  const sessions = [
    session("2026-12-01", { s1: "present", s2: "absent" }, { coaches: [coach("c1")] }),
    session("2026-12-03", { s1: "present", s2: "present" }, { coaches: [coach("c1"), coach("c2", false)] }),
    session("2026-12-04", { s3: "absent" }, { group: "g2", coaches: [coach("c2")] }),
  ];
  const coaches = coachBreakdown(sessions);
  assert.deepEqual(coaches.map(row => [row.id, row.sessions, row.tally.rate]), [["c1", 2, 75], ["c2", 2, 67]]);
  const groups = groupBreakdown(sessions);
  assert.deepEqual(groups.map(row => [row.id, row.sessions, row.tally.marked, row.swimmers.size]), [["g1", 2, 4, 2], ["g2", 1, 1, 1]]);
});

test("absence streak: N in a row triggers; unmarked sessions are skipped; an excused session resets the count", () => {
  const settings = defaultRadarSettings;
  const streaks = (sessions: RadarSession[], value = settings) => familyAlerts(sessions, value, TODAY).filter(alert => alert.kind === "consecutive_absences");
  const streak = [session("2026-12-01", { s1: "present" }), session("2026-12-03", { s1: "absent" }), session("2026-12-05", { s1: null }), session("2026-12-08", { s1: "absent" })];
  const [alert] = streaks(streak);
  assert.equal(alert.kind, "consecutive_absences");
  assert.deepEqual(alert.absenceDates, ["2026-12-03", "2026-12-08"]);
  assert.equal(alert.key, streak[1].id, "the key is the first absence of the streak, so it stays stable while the streak grows");
  assert.equal(alert.lastPresent, "2026-12-01");
  const grown = streaks([...streak, session("2026-12-10", { s1: "absent" })])[0];
  assert.equal(grown.key, streak[1].id);
  assert.equal(streaks([session("2026-12-03", { s1: "absent" }), session("2026-12-05", { s1: "excused" }), session("2026-12-08", { s1: "absent" })]).length, 0);
  assert.equal(streaks([session("2026-12-08", { s1: "absent" })]).length, 0);
  assert.equal(streaks(streak, { ...settings, consecutiveAbsences: 3 }).length, 0);
});

test("low-rate alert needs at least 3 marked sessions this month and a rate under the threshold", () => {
  const two = [session("2026-12-01", { s1: "absent" }), session("2026-12-03", { s1: "present" })];
  assert.equal(familyAlerts(two, defaultRadarSettings, TODAY).filter(alert => alert.kind === "low_rate").length, 0);
  const three = [...two, session("2026-12-05", { s1: "excused" }), session("2026-11-20", { s1: "absent" })];
  const low = familyAlerts(three, defaultRadarSettings, TODAY).find(alert => alert.kind === "low_rate");
  assert.equal(low?.key, "2026-12");
  assert.equal(low?.tally?.rate, 33);
  assert.equal(familyAlerts(three, { ...defaultRadarSettings, minimumRate: 30 }, TODAY).filter(alert => alert.kind === "low_rate").length, 0);
});

test("unmarked sessions: past, open or closed, with at least one active swimmer left blank", () => {
  const sessions = [
    session("2026-12-08", { s1: null, s2: "present" }), session("2026-12-09", { s1: "present" }),
    session("2026-12-10", { s1: null }, { status: "scheduled" }), session("2026-12-11", { s1: null }, { status: "cancelled" }),
    session("2026-12-15", { s1: null }, { status: "open" }), session("2026-12-11", { s1: null }, { withdrawn: ["s1"] }),
  ];
  const result = unmarkedSessions(sessions, radarPeriod("month", TODAY), TODAY);
  assert.deepEqual(result.map(item => [item.date, item.unmarked, item.roster, item.coaches]), [["2026-12-08", 1, 2, ["Coach c1"]]]);
});

test("follow-ups attach to their alert; resolved ones leave the default list", () => {
  const sessions = [session("2026-12-03", { s1: "absent", s2: "absent" }), session("2026-12-08", { s1: "absent", s2: "absent" })];
  const alerts = familyAlerts(sessions, defaultRadarSettings, TODAY);
  const followups = [{ id: "f1", swimmer_id: "s1", alert_kind: "consecutive_absences", alert_key: sessions[0].id, status: "resolved" as const, note: null, row_version: 2, updated_by_name: "Admin", updated_at: "2026-12-12T09:00:00Z" }];
  const merged = withFollowups(alerts, followups);
  assert.deepEqual(merged.map(alert => [alert.swimmerId, alert.status]), [["s1", "resolved"], ["s2", "to_contact"]]);
  assert.deepEqual(visibleFollowups(merged, "open").map(alert => alert.swimmerId), ["s2"]);
  assert.deepEqual(visibleFollowups(merged, "resolved").map(alert => alert.swimmerId), ["s1"]);
  assert.equal(visibleFollowups(merged, "all").length, 2);
});

test("the contact message is French, names the child, the dates and the academy, and sends nothing", () => {
  const sessions = [session("2026-12-03", { s1: "absent" }), session("2026-12-08", { s1: "absent" })];
  const message = contactMessage(familyAlerts(sessions, defaultRadarSettings, TODAY)[0], "Shark Aquatics");
  assert.match(message, /^Bonjour, nous avons remarqué que Nageur n’a pas pu venir aux 2 dernières séances du Groupe g1/);
  assert.match(message, /3 déc\.? et 8 déc\.?/);
  assert.match(message, /L’équipe Shark Aquatics$/);
});

test("radar writes pin the academy and validate thresholds, alert keys and statuses", async () => {
  const { port, calls } = fake();
  const repo = adminRepository(port, A);
  await repo.saveRadarSettings({ consecutive: 3, minimumRate: 70, p_academy: "forged" });
  assert.deepEqual(calls.at(-1)?.filters, { p_academy: A, p_expected: null, p_consecutive: 3, p_minimum_rate: 70 });
  assert.throws(() => repo.saveRadarSettings({ consecutive: 1, minimumRate: 70 }), { field: "consecutive" });
  assert.throws(() => repo.saveRadarSettings({ consecutive: 2, minimumRate: 101 }), { field: "minimumRate" });
  await repo.setFollowup({ swimmerId: CHILD, kind: "low_rate", key: "2026-12", status: "contacted", note: "  Appel  " });
  assert.equal(calls.at(-1)?.name, "academy_set_attendance_followup");
  assert.deepEqual(calls.at(-1)?.filters, { p_academy: A, p_swimmer: CHILD, p_kind: "low_rate", p_key: "2026-12", p_expected: null, p_status: "contacted", p_note: "Appel" });
  assert.throws(() => repo.setFollowup({ swimmerId: CHILD, kind: "low_rate", key: CHILD, status: "contacted" }), { field: "key" });
  assert.throws(() => repo.setFollowup({ swimmerId: CHILD, kind: "consecutive_absences", key: "2026-12", status: "contacted" }), { field: "key" });
  assert.throws(() => repo.setFollowup({ swimmerId: CHILD, kind: "low_rate", key: "2026-12", status: "called" }), { field: "status" });
  assert.throws(() => repo.setFollowup({ swimmerId: CHILD, kind: "sms", key: "2026-12", status: "contacted" }), { field: "kind" });
});
