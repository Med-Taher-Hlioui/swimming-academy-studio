import assert from "node:assert/strict";
import { test } from "node:test";
import type { AcademyPort, Filters } from "../src/features/academy/backend/access";
import { parentRepository } from "../src/features/academy/backend/repositories";
import { absenceItems, buildFeed, documentItems, noteItems, readKeysFromForm, type FeedChild } from "../src/features/academy/parent/notifications";
import { achievedByLevel, frenchGain, frenchTime, improvements, progressSummary, sinceMonth, type PublishedTime } from "../src/features/academy/parent/progress";

const TODAY = "2026-12-12";
const A = "aaaaaaaa-0000-4000-8000-000000000001", USER = "cccccccc-0000-4000-8000-000000000003", MEMBERSHIP = "eeeeeeee-0000-4000-8000-000000000005";
const LINA = "fb885f7b-58a3-43de-859e-27b50a14fba7", ADAM = "e6e65605-6019-49b0-a89a-c14d0af670fe";
const time = (id: string, event: string, pool: number, hundredths: number, day: string): PublishedTime => ({ id, event_code: event, pool_length: pool, time_hundredths: hundredths, swum_on: day });
const child = (id: string, name: string, extra: Partial<FeedChild> = {}): FeedChild => ({ id, name, attendance: [], documents: [], ...extra });
const mark = (n: number, day: string, value: "present" | "absent" | "excused" | null, status = "closed") =>
  ({ session_id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, session_date: day, status, group_name: "Groupe A", mark: value });

function fake(role = "parent") {
  const calls: { name: string; filters: Filters; columns?: string }[] = [];
  const port: AcademyPort = {
    identity: async () => ({ id: USER, verified: true }),
    async rows<T>(name: string, columns: string, filters: Filters) {
      calls.push({ name, filters, columns });
      if (name === "academy_memberships") return (filters.academy_id === A && filters.role === role ? [{ id: MEMBERSHIP }] : []) as T[];
      if (name === "academies") return (filters.id === A ? [{ id: A }] : []) as T[];
      if (name === "parent_notification_reads") return [{ item_key: "note:x" }] as T[];
      return [] as T[];
    },
    async count() { return 0; },
    async rpc<T>(name: string, filters: Filters, columns?: string) {
      calls.push({ name, filters, columns });
      return (name === "academy_parent_alert_settings" ? [{ consecutive_absences: 3, minimum_rate: 50 }] : 1) as T;
    },
  };
  return { port, calls };
}

test("improvement wording: −1,2 s since the first published time, in plain French", () => {
  const list = improvements([
    time("a", "NL-50", 25, 3800, "2026-10-04"), time("b", "NL-50", 25, 3720, "2026-11-08"), time("c", "NL-50", 25, 3680, "2026-12-06"),
    time("d", "DOS-50", 25, 4480, "2026-12-05"),
    time("e", "BR-50", 25, 5000, "2026-10-01"), time("f", "BR-50", 25, 5005, "2026-12-01"),
    time("g", "PAP-50", 25, 4500, "2026-11-01"), time("h", "PAP-50", 25, 4495, "2026-12-01"),
  ], TODAY);
  assert.deepEqual(list.map(item => item.sentence), [
    "−1,2 s sur le 50 m nage libre (bassin de 25 m) depuis octobre",
    "Premier temps partagé sur le 50 m dos (bassin de 25 m) : 44,80 s",
  ]);
  assert.equal(sinceMonth("2025-11-02", TODAY), "depuis novembre 2025");
  assert.equal(frenchTime(6532), "1:05,32");
  assert.equal(frenchGain(125), "1,25 s");
  assert.equal(improvements([], TODAY).length, 0);
});

test("the same event in two pool lengths is compared separately", () => {
  const list = improvements([time("a", "NL-50", 25, 3800, "2026-10-01"), time("b", "NL-50", 50, 3700, "2026-12-01")], TODAY);
  assert.deepEqual(list.map(item => item.kind), ["first", "first"]);
});

test("achieved skills are grouped by level in catalogue order; unknown codes are ignored", () => {
  const catalogue = [
    { code: "flip_turn", level: "developing", label: "Virage culbute", sort_order: 15 },
    { code: "ventral_float", level: "beginner", label: "Flottaison ventrale", sort_order: 1 },
    { code: "flutter_kick", level: "beginner", label: "Battements de jambes", sort_order: 4 },
  ];
  const groups = achievedByLevel([{ skill_code: "flutter_kick", achieved_on: TODAY }, { skill_code: "ventral_float", achieved_on: null },
    { skill_code: "flip_turn", achieved_on: "2026-12-01" }, { skill_code: "unknown", achieved_on: null }], catalogue);
  assert.deepEqual(groups.map(group => [group.title, group.items.map(item => item.label)]),
    [["Débutant", ["Flottaison ventrale", "Battements de jambes"]], ["Intermédiaire", ["Virage culbute"]]]);
});

test("home progress summary says nothing until something is published", () => {
  assert.equal(progressSummary([], [], 0, TODAY).hasData, false);
  const summary = progressSummary([time("a", "NL-50", 25, 3800, "2026-10-04"), time("b", "NL-50", 25, 3680, "2026-12-06")], [], 2, TODAY);
  assert.deepEqual([summary.hasData, summary.achieved, summary.headline], [true, 2, "−1,2 s sur le 50 m nage libre (bassin de 25 m) depuis octobre"]);
});

test("coach notes become feed items only for the parent's own children", () => {
  const items = noteItems([
    { id: "11111111-0000-4000-8000-000000000001", swimmer_id: LINA, body: "Bonne coulée aujourd’hui", published_at: "2026-12-10T09:00:00Z" },
    { id: "11111111-0000-4000-8000-000000000002", swimmer_id: "someone-else", body: "Pas pour vous", published_at: "2026-12-10T09:00:00Z" },
  ], [{ id: LINA, name: "Lina" }]);
  assert.deepEqual(items.map(item => [item.key, item.title, item.date]), [["note:11111111-0000-4000-8000-000000000001", "Nouvelle note pour Lina", "2026-12-10"]]);
});

test("absence alerts follow the radar rules: streak (excused ends it) and low monthly rate", () => {
  const settings = { consecutiveAbsences: 2, minimumRate: 60 };
  const streak = absenceItems(child(ADAM, "Adam", { attendance: [mark(1, "2026-12-03", "present"), mark(2, "2026-12-05", "absent"), mark(3, "2026-12-07", "absent")] }), settings, TODAY);
  assert.equal(streak[0].key, `absence:${ADAM}:streak:00000000-0000-4000-8000-000000000002`);
  assert.equal(streak[0].title, "Adam : 2 absences de suite");
  assert.match(streak[0].body, /5 décembre et 7 décembre/);
  const excused = absenceItems(child(ADAM, "Adam", { attendance: [mark(1, "2026-12-05", "absent"), mark(2, "2026-12-07", "excused")] }), settings, TODAY);
  assert.equal(excused.length, 0);
  const rate = absenceItems(child(LINA, "Lina", { attendance: [mark(1, "2026-12-01", "absent"), mark(2, "2026-12-03", "present"), mark(3, "2026-12-05", "excused"), mark(4, "2026-12-08", "present")] }),
    { consecutiveAbsences: 5, minimumRate: 60 }, TODAY);
  assert.deepEqual(rate.map(item => item.key), [`absence:${LINA}:rate:2026-12`]);
  assert.equal(absenceItems(child(LINA, "Lina", { attendance: [mark(1, "2026-12-14", "absent", "scheduled"), mark(2, "2026-12-15", "absent", "scheduled")] }), settings, TODAY).length, 0);
});

test("document reminders only for published records that need action, keyed by status and expiry", () => {
  const items = documentItems(child(LINA, "Lina", { documents: [
    { document_type: "certificate", status: "received", valid_until: "2026-12-30" },
    { document_type: "insurance", status: "received", valid_until: "2026-12-01" },
    { document_type: "photo_consent", status: "missing" },
    { document_type: "registration_form", status: "received" },
  ] }), TODAY);
  assert.deepEqual(items.map(item => item.key), [
    `document:${LINA}:certificate:expiring:2026-12-30`, `document:${LINA}:photo_consent:missing:none`, `document:${LINA}:insurance:expired:2026-12-01`,
  ].sort((a, b) => items.findIndex(item => item.key === a) - items.findIndex(item => item.key === b)));
  assert.equal(items.length, 3);
  assert.ok(items.every(item => !item.key.includes("registration_form")));
  assert.equal(documentItems(child(LINA, "Lina"), TODAY).length, 0, "no published record, no reminder");
});

test("the feed applies each parent's read marks, sorts newest first and counts unread", () => {
  const notes = [{ id: "11111111-0000-4000-8000-000000000001", swimmer_id: LINA, body: "Note", published_at: "2026-12-01T09:00:00Z" },
    { id: "11111111-0000-4000-8000-000000000002", swimmer_id: ADAM, body: "Note 2", published_at: "2026-12-11T09:00:00Z" }];
  const feed = buildFeed({ notes, children: [child(LINA, "Lina"), child(ADAM, "Adam")], settings: { consecutiveAbsences: 2, minimumRate: 60 }, today: TODAY,
    read: ["note:11111111-0000-4000-8000-000000000001"] });
  assert.deepEqual(feed.items.map(item => [item.swimmerName, item.unread]), [["Adam", true], ["Lina", false]]);
  assert.equal(feed.unread, 1);
});

test("mark-as-read forms keep only well-formed keys", () => {
  assert.deepEqual(readKeysFromForm(["note:abc", "note:abc", "payment:1", "note:<x>", 5, `absence:${LINA}:rate:2026-12`]), ["note:abc", `absence:${LINA}:rate:2026-12`]);
  assert.equal(readKeysFromForm(Array.from({ length: 300 }, (_, i) => `note:k${i}`)).length, 200);
});

test("parent reads and read marks go through the parent role and the pinned academy", async () => {
  const { port, calls } = fake(), repo = parentRepository(port, A);
  assert.deepEqual(await repo.alertSettings(), { consecutiveAbsences: 3, minimumRate: 50 });
  assert.deepEqual(calls.at(-1)?.filters, { p_academy: A });
  assert.deepEqual(await repo.readKeys(), ["note:x"]);
  assert.deepEqual(calls.at(-1)?.filters, { academy_id: A });
  await repo.markRead(["note:abc", `absence:${LINA}:streak:x`]);
  assert.deepEqual(calls.at(-1), { name: "academy_mark_notifications_read", columns: undefined, filters: { p_keys: ["note:abc", `absence:${LINA}:streak:x`], p_academy: A } as unknown as Filters });
  await assert.rejects(repo.markRead(["payment:1"]), { code: "invalid_input" });
  await assert.rejects(repo.markRead([]), { code: "invalid_input" });
  for (const role of ["coach", "admin"]) await assert.rejects(parentRepository(fake(role).port, A).markRead(["note:abc"]), { code: "forbidden" });
});
