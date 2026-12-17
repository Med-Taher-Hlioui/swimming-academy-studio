import assert from "node:assert/strict";
import { test } from "node:test";
import type { AcademyPort, Filters } from "../src/features/academy/backend/access";
import { coachRepository } from "../src/features/academy/backend/repositories";
import { localCoachConfig, workspaceCoachConfig, workspaceCookies } from "../src/lib/supabase/local-admin-config";
import {
  allPresentPlan, assignedOn, canPublishNote, filterSwimmers, noteFilter, noteIntent, pendingSessions, progressPoints, publishConfirmation,
  rosterProgress, seasonAttendance, sessionAction, swimmerFilters, swimmersOn, timeBatchFromForm, todaySessions, type CoachSession, type RosterEntry,
} from "../src/features/academy/coach/rules";

const TODAY = "2026-12-12";
const A = "aaaaaaaa-0000-4000-8000-000000000001", B = "bbbbbbbb-0000-4000-8000-000000000002", USER = "cccccccc-0000-4000-8000-000000000003";
const S1 = "dddddddd-0000-4000-8000-000000000004", S2 = "dddddddd-0000-4000-8000-000000000005", S3 = "dddddddd-0000-4000-8000-000000000006";
const MEMBERSHIP = "eeeeeeee-0000-4000-8000-000000000007", SESSION = "ffffffff-0000-4000-8000-000000000008", NOTE = "ffffffff-0000-4000-8000-000000000009";
const REQUEST = "12345678-0000-4000-8000-000000000010";

function fake(role = "coach") {
  const calls: { name: string; filters: Filters; columns?: string }[] = [];
  const port: AcademyPort = {
    identity: async () => ({ id: USER, verified: true }),
    async rows<T>(name: string, columns: string, filters: Filters) {
      calls.push({ name, filters, columns });
      const values = name === "academy_memberships"
        ? filters.academy_id === A && filters.profile_id === USER && filters.role === role && filters.status === "active" ? [{ id: MEMBERSHIP }] : []
        : name === "academies" && filters.id === A ? [{ id: A }] : [];
      return values as T[];
    },
    async count(name, filters) { calls.push({ name, filters }); return 0; },
    async rpc<T>(name: string, filters: Filters, columns?: string) {
      calls.push({ name, filters, columns });
      return (name === "academy_mark_attendance" ? { status: filters.p_status, version: 4, changed: true } : NOTE) as T;
    },
  };
  return { port, calls };
}
const last = (calls: { name: string; filters: Filters }[]) => calls.at(-1)!;
const entry = (swimmer: string, mark: RosterEntry["mark"], extra: Partial<RosterEntry> = {}): RosterEntry =>
  ({ id: "r-" + swimmer, swimmer_id: swimmer, swimmer_name_snapshot: "Nageur " + swimmer.slice(-1), withdrawn_at: null, attendance_version: 2, mark, ...extra });
const session = (date: string, status: string, roster: RosterEntry[], extra: Partial<CoachSession> = {}): CoachSession =>
  ({ id: SESSION, session_date: date, starts_at: null, group_name_snapshot: "Groupe A", status, row_version: 1, roster, ...extra });
function form(values: Record<string, string | string[]>) {
  return { get: (name: string) => { const value = values[name]; return Array.isArray(value) ? value[0] ?? null : value ?? null; },
    getAll: (name: string) => { const value = values[name]; return Array.isArray(value) ? value : value === undefined ? [] : [value]; } };
}

test("a coach sees only swimmers assigned that day to a group assigned to them that day", () => {
  const myGroups = [
    { group_id: "g-current", valid_from: "2026-11-01", valid_until: null, cancelled_at: null },
    { group_id: "g-ended", valid_from: "2026-11-01", valid_until: TODAY, cancelled_at: null },
    { group_id: "g-future", valid_from: "2026-12-13", valid_until: null, cancelled_at: null },
    { group_id: "g-cancelled", valid_from: "2026-11-01", valid_until: null, cancelled_at: "2026-12-01T10:00:00Z" },
  ];
  const assignments = [
    { group_id: "g-current", swimmer_id: S1, valid_from: "2026-10-01", valid_until: null, cancelled_at: null },
    { group_id: "g-current", swimmer_id: S2, valid_from: "2026-10-01", valid_until: "2026-12-10", cancelled_at: null },
    { group_id: "g-ended", swimmer_id: S3, valid_from: "2026-10-01", valid_until: null, cancelled_at: null },
    { group_id: "g-future", swimmer_id: S3, valid_from: "2026-10-01", valid_until: null, cancelled_at: null },
    { group_id: "g-cancelled", swimmer_id: S3, valid_from: "2026-10-01", valid_until: null, cancelled_at: null },
    { group_id: "g-other-coach", swimmer_id: S3, valid_from: "2026-10-01", valid_until: null, cancelled_at: null },
  ];
  assert.deepEqual(swimmersOn(myGroups, assignments, TODAY).map(row => row.swimmer_id), [S1]);
  assert.deepEqual(swimmersOn(myGroups, assignments, "2026-12-09").map(row => row.swimmer_id).sort(), [S1, S2, S3].sort());
  assert.deepEqual(swimmersOn(myGroups, assignments, "2026-12-13").map(row => row.swimmer_id).sort(), [S1, S3].sort());
  assert.equal(assignedOn({ valid_from: TODAY, valid_until: null, cancelled_at: null }, TODAY), true, "start day included");
  assert.equal(assignedOn({ valid_from: "2026-01-01", valid_until: TODAY, cancelled_at: null }, TODAY), false, "end day excluded");
});

test("coach writes require an active coach membership in the academy", async () => {
  for (const role of ["parent", "admin"]) {
    const { port, calls } = fake(role);
    await assert.rejects(coachRepository(port, A).setSessionStatus({ sessionId: SESSION, status: "open", version: 1 }), { code: "forbidden" });
    assert.equal(calls.filter(call => call.name.startsWith("academy_coach")).length, 0);
  }
  const { port } = fake();
  await assert.rejects(coachRepository(port, B).saveNote({ swimmerId: S1, body: "Bien" }), { code: "forbidden" });
});

test("opening and closing a session pin the academy and accept only open or closed", async () => {
  const { port, calls } = fake(), repo = coachRepository(port, A);
  await repo.setSessionStatus({ sessionId: SESSION, status: "open", version: 1 });
  assert.deepEqual(last(calls), { name: "academy_coach_session_status", columns: undefined, filters: { p_session: SESSION, p_status: "open", p_expected: 1, p_academy: A } });
  await repo.setSessionStatus({ sessionId: SESSION, status: "closed", version: 2 });
  assert.equal(last(calls).filters.p_status, "closed");
  for (const bad of [{ status: "cancelled" }, { status: "open", version: 0 }, { status: "open", sessionId: "x" }])
    await assert.rejects(repo.setSessionStatus({ sessionId: SESSION, version: 1, ...bad }), { code: "invalid_input" }, JSON.stringify(bad));
});

test("attendance marks accept present, absent, excused or clearing, with a request id", async () => {
  const { port, calls } = fake(), repo = coachRepository(port, A);
  const result = await repo.markAttendance({ sessionId: SESSION, swimmerId: S1, status: "present", version: 0, requestId: REQUEST });
  assert.deepEqual(result, { status: "present", version: 4, changed: true });
  assert.deepEqual(last(calls).filters, { p_session: SESSION, p_swimmer: S1, p_request: REQUEST, p_expected: 0, p_status: "present", p_reason: null, p_academy: A });
  await repo.markAttendance({ sessionId: SESSION, swimmerId: S1, status: null, version: 4, requestId: REQUEST });
  assert.equal(last(calls).filters.p_status, null);
  for (const bad of [{ status: "late" }, { requestId: "nope" }, { version: -1 }])
    await assert.rejects(repo.markAttendance({ sessionId: SESSION, swimmerId: S1, status: "absent", version: 1, requestId: REQUEST, ...bad }), { code: "invalid_input" });
});

test("notes: saving creates an internal note; publishing is a separate versioned call", async () => {
  const { port, calls } = fake(), repo = coachRepository(port, A);
  await repo.saveNote({ swimmerId: S1, body: "  Bonne coulée  " });
  assert.deepEqual(last(calls), { name: "academy_save_note", columns: undefined, filters: { p_id: null, p_expected: null, p_swimmer: S1, p_session: null, p_body: "Bonne coulée", p_academy: A } });
  await repo.publishNote({ id: NOTE, version: 1 });
  assert.deepEqual(last(calls), { name: "academy_coach_publish_note", columns: undefined, filters: { p_note: NOTE, p_expected: 1, p_academy: A } });
  await assert.rejects(repo.saveNote({ swimmerId: S1, body: "   " }), { code: "invalid_input" });
  await assert.rejects(repo.publishNote({ id: NOTE }), { code: "invalid_input" });
});

test("coach time and skill writes reuse the Phase 8 validation", async () => {
  const { port, calls } = fake(), repo = coachRepository(port, A);
  await repo.recordSwimResult({ swimmerId: S1, event: "DOS-50", pool: 25, time: 4100, swumOn: TODAY, context: "time_trial" });
  assert.equal(last(calls).name, "academy_record_swim_result");
  assert.equal(last(calls).filters.p_academy, A);
  await assert.rejects(repo.recordSwimResult({ swimmerId: S1, event: "4N-100", pool: 50, time: 9000, swumOn: TODAY, context: "training" }), { code: "invalid_input" });
  await repo.setSwimmerSkill({ swimmerId: S1, skill: "flip_turn", status: "achieved", achievedOn: TODAY });
  assert.equal(last(calls).name, "academy_set_swimmer_skill");
  await repo.publishSwimResult({ id: NOTE, version: 1, visible: true });
  assert.equal(last(calls).name, "academy_publish_swim_result");
});

test("today shows only today's non-cancelled sessions; the main action opens then marks", () => {
  const sessions = [session(TODAY, "scheduled", []), session(TODAY, "cancelled", [], { id: "x" }), session("2026-12-11", "open", [], { id: "y" })];
  assert.deepEqual(todaySessions(sessions, TODAY).map(row => row.status), ["scheduled"]);
  assert.equal(sessionAction({ status: "scheduled", session_date: TODAY }, TODAY), "open_and_mark");
  assert.equal(sessionAction({ status: "scheduled", session_date: "2026-12-13" }, TODAY), null);
  assert.equal(sessionAction({ status: "open", session_date: TODAY }, TODAY), "mark");
  assert.equal(sessionAction({ status: "cancelled", session_date: TODAY }, TODAY), null);
});

test("pending sessions: last 7 days, held, with an active swimmer still unmarked", () => {
  const sessions = [
    session("2026-12-10", "closed", [entry(S1, "present"), entry(S2, null)], { id: "a" }),
    session("2026-12-09", "open", [entry(S1, "present"), entry(S2, null, { withdrawn_at: "2026-12-09T08:00:00Z" })], { id: "b" }),
    session("2026-12-01", "closed", [entry(S1, null)], { id: "c" }),
    session("2026-12-11", "scheduled", [entry(S1, null)], { id: "d" }),
    session(TODAY, "open", [entry(S1, null)], { id: "e" }),
  ];
  assert.deepEqual(pendingSessions(sessions, TODAY).map(row => row.id), ["a"]);
});

test("'Tous présents' marks only unmarked active swimmers and keeps corrections", () => {
  const roster = [entry(S1, "absent"), entry(S2, null, { attendance_version: 5 }), entry(S3, null, { withdrawn_at: "2026-12-12T08:00:00Z" })];
  assert.deepEqual(allPresentPlan(roster), [{ swimmerId: S2, version: 5 }]);
  assert.deepEqual(rosterProgress(roster), { marked: 1, total: 2 });
});

test("swimmer search ignores accents and case; unknown levels fall back to all", () => {
  const rows = [{ id: S1, display_name: "Élise Ben Ali", level: "beginner", group_name: "A" }, { id: S2, display_name: "Adam", level: "advanced", group_name: "B" }];
  assert.deepEqual(filterSwimmers(rows, swimmerFilters({ q: "elise" })).map(row => row.id), [S1]);
  assert.deepEqual(filterSwimmers(rows, swimmerFilters({ level: "advanced" })).map(row => row.id), [S2]);
  assert.deepEqual(swimmerFilters({ q: ["x"], level: "expert" }), { q: "", level: "" });
});

test("season attendance counts my held sessions since 1 September: present ÷ marked", () => {
  const marks = [
    { session_date: "2026-09-02", session_status: "closed", status: "present" as const },
    { session_date: "2026-10-02", session_status: "closed", status: "absent" as const },
    { session_date: "2026-11-02", session_status: "closed", status: null },
    { session_date: "2026-08-30", session_status: "closed", status: "absent" as const },
    { session_date: "2026-11-05", session_status: "cancelled", status: "absent" as const },
  ];
  const tally = seasonAttendance(marks, TODAY);
  assert.deepEqual([tally.present, tally.marked, tally.rate], [1, 2, 50]);
});

test("progress chart: oldest left, faster higher, one best time", () => {
  const points = progressPoints([
    { swum_on: "2026-11-01", time_hundredths: 3600, context: "training" },
    { swum_on: "2026-10-01", time_hundredths: 3800, context: "training" },
    { swum_on: "2026-12-01", time_hundredths: 3500, context: "competition" },
  ], 320, 140, 16);
  assert.deepEqual(points.map(point => point.swum_on), ["2026-10-01", "2026-11-01", "2026-12-01"]);
  assert.deepEqual([points[0].x, points[2].x], [16, 304]);
  assert.ok(points[2].y < points[1].y && points[1].y < points[0].y);
  assert.deepEqual(points.map(point => point.best), [false, false, true]);
  assert.deepEqual(progressPoints([]), []);
});

test("Chronos form: one event for several swimmers, unreadable times are flagged", () => {
  const batch = timeBatchFromForm(form({ mode: "trial", event: "NL-50", pool: "25", swumOn: TODAY, swimmer: [S1, S2, "bad"], ["time-" + S1]: "32,40", ["time-" + S2]: "1:65" }));
  assert.equal(batch.context, "time_trial");
  assert.deepEqual(batch.rows.map(row => row.time), [3240, null]);
  assert.deepEqual(batch.invalid, [S2]);
  assert.deepEqual(batch.errors, []);
  assert.equal(timeBatchFromForm(form({ event: "NL-50", pool: "25", swumOn: TODAY, swimmer: [S1], ["time-" + S1]: "30" })).context, "training");
  assert.equal(timeBatchFromForm(form({ event: "4N-100", pool: "50", swumOn: TODAY, swimmer: [S1] })).errors.length, 1);
  assert.equal(timeBatchFromForm(form({ event: "NL-75", pool: "33", swumOn: "", swimmer: [] })).errors.length, 4);
});

test("note publication is explicit: author only, internal only, confirmation required", () => {
  const note = { id: NOTE, author_membership_id: MEMBERSHIP, visibility: "internal" as const, deleted_at: null, row_version: 1 };
  assert.equal(canPublishNote(note, MEMBERSHIP), true);
  assert.equal(canPublishNote(note, "someone-else"), false);
  assert.equal(canPublishNote({ ...note, visibility: "parent_visible" }, MEMBERSHIP), false);
  assert.equal(canPublishNote({ ...note, deleted_at: "2026-12-01" }, MEMBERSHIP), false);
  assert.deepEqual(noteIntent(form({ intent: "internal" })), { intent: "internal", confirmed: true });
  assert.deepEqual(noteIntent(form({ intent: "publish" })), { intent: "publish", confirmed: false });
  assert.deepEqual(noteIntent(form({ intent: "publish", confirm: "on" })), { intent: "publish", confirmed: true });
  assert.equal(noteFilter("parent_visible"), "parent_visible");
  assert.equal(noteFilter("deleted"), "all");
  assert.equal(publishConfirmation("Lina"), "Cette note sera visible par la famille de Lina.");
});

test("coach configuration is opt-in: loopback locally, the dedicated Preview branch on Vercel, own cookie", () => {
  const env = { SHARK_LOCAL_COACH: "1", SHARK_LOCAL_SUPABASE_URL: "http://127.0.0.1:54321", SHARK_LOCAL_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" };
  assert.deepEqual(localCoachConfig(env), { url: "http://127.0.0.1:54321", publishableKey: "sb_publishable_test" });
  assert.equal(localCoachConfig({ ...env, SHARK_LOCAL_COACH: "0" }), null);
  assert.equal(localCoachConfig({ ...env, SHARK_LOCAL_SUPABASE_URL: "https://example.supabase.co" }), null);
  assert.equal(workspaceCoachConfig({ ...env, VERCEL: "1" }), null, "Vercel without the exact Preview settings fails closed");
  const preview = { VERCEL: "1", VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "preview/academy-dev", SHARK_PREVIEW_ENABLED: "1",
    SHARK_PREVIEW_SUPABASE_URL: "https://dzepxtynubzhwmcezvvp.supabase.co", SHARK_PREVIEW_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" };
  assert.deepEqual(workspaceCoachConfig(preview), { url: "https://dzepxtynubzhwmcezvvp.supabase.co", publishableKey: "sb_publishable_test" });
  assert.equal(workspaceCoachConfig({ ...preview, VERCEL_GIT_COMMIT_REF: "main" }), null, "other branches fail closed");
  assert.equal(workspaceCoachConfig({ ...preview, VERCEL_ENV: "production" }), null, "production fails closed");
  assert.deepEqual([workspaceCookies("coach", preview).name, workspaceCookies("coach", preview).secure, workspaceCookies("coach", preview).path], ["shark-preview-coach", true, "/coach"]);
  const cookie = workspaceCookies("coach");
  assert.deepEqual([cookie.name, cookie.path, cookie.httpOnly], ["shark-local-coach", "/coach", true]);
  assert.notEqual(cookie.name, workspaceCookies("parent").name);
  assert.notEqual(cookie.name, workspaceCookies("admin").name);
});
