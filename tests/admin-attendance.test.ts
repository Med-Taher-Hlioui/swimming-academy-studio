import assert from "node:assert/strict";
import { test } from "node:test";
import type { SwimmerAssignment, AttendanceRevision, SessionRosterRow } from "../src/features/academy/backend/contracts";
import { attendanceHistoryLabel, attendanceMark, attendancePeriod, attendanceSummary, filterSessions, missingRosterAssignments, paginate, rosterEligibility, type AttendanceSession } from "../src/features/academy/admin/attendance/model";

const group = "aaaaaaaa-0000-4000-8000-000000000001", swimmer1 = "bbbbbbbb-0000-4000-8000-000000000002", swimmer2 = "cccccccc-0000-4000-8000-000000000003";
function roster(id: string, name: string, status: SessionRosterRow["attendance"] = null, overrides: Partial<SessionRosterRow> = {}): SessionRosterRow {
  return { id, group_id: group, swimmer_id: name === "Rania" ? swimmer1 : swimmer2, group_swimmer_id: null, swimmer_name_snapshot: name, level_snapshot: "beginner", roster_source: "manual", added_reason: "Synthetic test fixture", attendance_version: 0, withdrawn_at: null, withdrawal_reason: null, row_version: 1, attendance: status, ...overrides };
}
function session(id: string, date: string, status: AttendanceSession["status"], entries: SessionRosterRow[] = []): AttendanceSession {
  return { id, group_id: group, schedule_rule_id: null, session_date: date, timezone: "Africa/Tunis", group_name_snapshot: "Groupe fictif", level_snapshot: "beginner", capacity_snapshot: 8, status, starts_at: null, ends_at: null, row_version: 1, coaches: [{ coach_id: "dddddddd-0000-4000-8000-000000000004", coach_name_snapshot: "Coach démo", is_primary: true }], roster: entries };
}

test("period defaults to the academy-local month and clamps the daily summary into a selected month", () => {
  assert.deepEqual(attendancePeriod({}, new Date("2026-11-24T12:00:00Z")), {
    today: "2026-11-24", month: 11, year: 2026, start: "2026-11-01", end: "2026-12-01", day: "2026-11-24", rangeStart: "2026-11-01", rangeEnd: "2026-11-30", rangeEndExclusive: "2026-12-01", label: "novembre 2026",
  });
  assert.equal(attendancePeriod({ month: "6", year: "2026" }, new Date("2026-11-24T12:00:00Z")).day, "2026-06-30");
  assert.deepEqual([attendancePeriod({ month: "6", year: "2026" }, new Date("2026-11-24T12:00:00Z")).rangeStart, attendancePeriod({ month: "6", year: "2026" }, new Date("2026-11-24T12:00:00Z")).rangeEnd], ["2026-06-01", "2026-06-30"]);
  assert.equal(attendancePeriod({ month: "12", year: "2026", day: "2026-12-08" }, new Date("2026-11-24T12:00:00Z")).day, "2026-12-08");
  assert.equal(attendancePeriod({ month: "2", year: "2026", day: "2026-02-30" }, new Date("2026-11-24T12:00:00Z")).day, "2026-02-28");
  const range = attendancePeriod({ month: "6", year: "2026", rangeStart: "2026-05-15", rangeEnd: "2026-06-12" }, new Date("2026-11-24T12:00:00Z"));
  assert.deepEqual([range.rangeStart, range.rangeEnd, range.rangeEndExclusive], ["2026-05-15", "2026-06-12", "2026-06-13"]);
  assert.equal(attendancePeriod({ month: "6", year: "2026", rangeStart: "2026-07-01", rangeEnd: "2026-06-30" }, new Date("2026-11-24T12:00:00Z")).rangeStart, "2026-06-01");
});

test("summary counts all three marks, leaves missing unmarked, excludes withdrawn and cancelled roster", () => {
  const rows = [
    roster("r1", "Rania", { status: "present", row_version: 1 }),
    roster("r2", "Sami", { status: "absent", row_version: 1 }),
    roster("r3", "Withdrawn", { status: "present", row_version: 1 }, { withdrawn_at: "2026-11-20T00:00:00Z", withdrawal_reason: "Correction" }),
    roster("r4", "Unmarked"),
  ];
  const result = attendanceSummary([session("s1", "2026-11-20", "closed", rows), session("s2", "2026-11-21", "cancelled", [roster("r5", "Cancelled", { status: "absent", row_version: 1 })])]);
  assert.deepEqual(result, { sessions: 1, scheduled: 0, open: 0, closed: 1, cancelled: 1, eligible: 3, present: 1, absent: 1, excused: 0, unmarked: 1, rate: 50 });
  assert.equal(attendanceSummary([session("s", "2026-11-20", "closed", [roster("x", "No marks")])]).rate, null);
});

test("filters session state, attendance status, group, coach and swimmer search", () => {
  const records = [session("s1", "2026-11-20", "closed", [roster("r1", "Rania", { status: "excused", row_version: 1 })]), session("s2", "2026-11-21", "scheduled", [roster("r2", "Sami")])];
  assert.deepEqual(filterSessions(records, { group, coach: "", sessionStatus: "closed", attendanceStatus: "excused", search: "ran" }).map(row => row.id), ["s1"]);
  assert.deepEqual(filterSessions(records, { group: "other", coach: "", sessionStatus: "", attendanceStatus: "", search: "" }), []);
  assert.deepEqual(filterSessions(records, { group: "", coach: "missing", sessionStatus: "", attendanceStatus: "", search: "" }), []);
  assert.deepEqual(filterSessions(records, { group: "", coach: "", sessionStatus: "", attendanceStatus: "unmarked", search: "sami" }).map(row => row.id), ["s2"]);
});

test("date-effective roster eligibility and missing assignment reporting preserve historical assignment boundaries", () => {
  const assignments: SwimmerAssignment[] = [
    { id: "ga1", group_id: group, swimmer_id: swimmer1, valid_from: "2026-09-01", valid_until: "2026-11-01", cancelled_at: null, row_version: 1 },
    { id: "ga2", group_id: group, swimmer_id: swimmer2, valid_from: "2026-11-01", valid_until: null, cancelled_at: null, row_version: 1 },
  ];
  assert.equal(rosterEligibility(roster("r1", "Rania", null, { roster_source: "group", group_swimmer_id: "ga1", swimmer_id: swimmer1 }), "2026-10-01", assignments).assigned, true);
  assert.equal(rosterEligibility(roster("r1", "Rania", null, { roster_source: "group", group_swimmer_id: "ga1", swimmer_id: swimmer1 }), "2026-11-01", assignments).assigned, false);
  const current = session("s", "2026-11-15", "open", [roster("r1", "Rania", null, { group_swimmer_id: "ga1", roster_source: "group", swimmer_id: swimmer1 })]);
  assert.deepEqual(missingRosterAssignments(current, assignments).map(item => item.swimmer_id), [swimmer2]);
  assert.equal(rosterEligibility(roster("manual", "Sami", null, { swimmer_id: swimmer2 }), "2026-11-15", assignments).assigned, true);
});

test("attendance relation normalization, immutable history labels and pagination are predictable", () => {
  assert.equal(attendanceMark([{ status: "present", row_version: 1 }])?.status, "present");
  assert.equal(attendanceMark([]), null);
  const revision: AttendanceRevision = { id: "rev", session_id: "s", swimmer_id: swimmer1, actor_membership_id: "admin", revision: 3, previous_status: "absent", new_status: "present", reason: "Correction vérifiée", created_at: "2026-11-20T12:00:00Z" };
  assert.equal(attendanceHistoryLabel(revision), "Absent → Présent");
  assert.deepEqual(paginate([1, 2, 3], 9, 2), { rows: [3], page: 2, pages: 2, total: 3 });
});
