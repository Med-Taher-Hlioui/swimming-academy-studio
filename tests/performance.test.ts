import assert from "node:assert/strict";
import { test } from "node:test";
import type { AcademyPort, Filters } from "../src/features/academy/backend/access";
import { adminRepository, parentRepository } from "../src/features/academy/backend/repositories";
import {
  eventCodes, eventLabel, formatSwimTime, parseSwimTime, seasonOf, strongestStroke, swimEvents, worldAquaticsPoints, type BestTime,
} from "../src/features/academy/performance/rules";

const A = "aaaaaaaa-0000-4000-8000-000000000001", USER = "cccccccc-0000-4000-8000-000000000003";
const CHILD = "dddddddd-0000-4000-8000-000000000004", MEMBERSHIP = "eeeeeeee-0000-4000-8000-000000000005";
const RESULT = "ffffffff-0000-4000-8000-000000000006";

function fake(role: "admin" | "parent" = "admin") {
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
    async rpc<T>(name: string, filters: Filters, columns?: string) { calls.push({ name, filters, columns }); return RESULT as T; },
  };
  return { port, calls };
}
const best = (event: string, points: number | null, pool = 25): BestTime => {
  const [stroke, distance] = event.split("-");
  return { event_code: event, stroke: stroke as BestTime["stroke"], distance: Number(distance), pool_length: pool, time_hundredths: 3000,
    swum_on: "2026-12-01", context: "training", result_id: RESULT, points };
};

test("events match the database list: 22 events, 100 m medley only in a 25 m pool", () => {
  assert.equal(swimEvents.length, 22);
  assert.ok(eventCodes.includes("NL-1500") && !eventCodes.includes("DOS-400"));
  assert.deepEqual(swimEvents.filter(event => event.shortCourseOnly).map(event => event.code), ["4N-100"]);
  assert.equal(eventLabel("PAP-100"), "100 m papillon");
  assert.equal(eventLabel("4N-200"), "200 m 4 nages");
});

test("times parse and format in hundredths", () => {
  assert.equal(parseSwimTime("1:05.32"), 6532);
  assert.equal(parseSwimTime("65.32"), 6532);
  assert.equal(parseSwimTime("65,32"), 6532);
  assert.equal(parseSwimTime("32.4"), 3240);
  assert.equal(parseSwimTime(" 29 "), 2900);
  assert.equal(parseSwimTime("18:30.05"), 111005);
  for (const bad of ["", "abc", "1:65.00", "1:5:00", "0", "0.00", "-30.00", "30.123", "60:00.00"]) assert.equal(parseSwimTime(bad), null, bad);
  assert.equal(formatSwimTime(6532), "1:05.32");
  assert.equal(formatSwimTime(2950), "29.50");
  assert.equal(formatSwimTime(111005), "18:30.05");
  for (const value of [1, 99, 100, 5999, 6000, 359999]) assert.equal(parseSwimTime(formatSwimTime(value)), value);
});

test("World Aquatics points: floor(1000 × (base ÷ time)³), exact at the boundary", () => {
  assert.equal(worldAquaticsPoints(2361, 3000), 487);
  assert.equal(worldAquaticsPoints(2283, 3000), 440);
  assert.equal(worldAquaticsPoints(2523, 4000), 250);
  assert.equal(worldAquaticsPoints(2361, 2361), 1000);
  assert.equal(worldAquaticsPoints(1000, 2000), 125);
  assert.throws(() => worldAquaticsPoints(2361, 0), RangeError);
});

test("strongest stroke needs points on two strokes and ignores 4 Nages", () => {
  assert.equal(strongestStroke([]).strongest, null);
  assert.equal(strongestStroke([best("NL-50", 500), best("NL-100", 520)]).message, "Pas encore assez de temps");
  assert.equal(strongestStroke([best("NL-50", 500), best("DOS-50", null)]).strongest, null);
  const result = strongestStroke([best("NL-50", 500), best("BR-100", 610, 50), best("BR-50", 590), best("4N-200", 900), best("DOS-50", null)]);
  assert.deepEqual(result.strongest, { stroke: "BR", points: 610, eventCode: "BR-100", poolLength: 50 });
  assert.deepEqual(result.ranked.map(item => item.stroke), ["BR", "NL"]);
  assert.equal(result.timesUsed, 3);
  assert.equal(strongestStroke([best("PAP-50", 400), best("DOS-50", 400)]).strongest?.stroke, "DOS");
});

test("seasons run from 1 September to 31 August", () => {
  assert.equal(seasonOf("2026-12-12"), "2026-2027");
  assert.equal(seasonOf("2026-09-01"), "2026-2027");
  assert.equal(seasonOf("2026-08-31"), "2025-2026");
});

test("recording a time sends the validated fields to the database", async () => {
  const { port, calls } = fake();
  await adminRepository(port, A).recordSwimResult({ swimmerId: CHILD, event: "NL-50", pool: 25, time: 3000, swumOn: "2026-12-10", context: "competition", competition: " Meeting " });
  assert.deepEqual(calls.at(-1), { name: "academy_record_swim_result", columns: undefined, filters: {
    p_swimmer: CHILD, p_event: "NL-50", p_pool: 25, p_time: 3000, p_swum_on: "2026-12-10", p_context: "competition", p_competition: "Meeting", p_academy: A } });
});

test("invalid times are rejected before reaching the database", async () => {
  const { port, calls } = fake(), repo = adminRepository(port, A);
  const base = { swimmerId: CHILD, event: "NL-50", pool: 25, time: 3000, swumOn: "2026-12-10", context: "training" };
  for (const bad of [{ event: "NL-75" }, { event: "4N-100", pool: 50 }, { pool: 33 }, { time: 0 }, { time: 360000 }, { context: "race" },
    { competition: "Meeting" }, { swumOn: "2026-13-01" }, { swimmerId: "nope" }])
    await assert.rejects(repo.recordSwimResult({ ...base, ...bad }), { code: "invalid_input" }, JSON.stringify(bad));
  assert.equal(calls.filter(call => call.name.startsWith("academy_record")).length, 0);
});

test("delete needs a reason; an achieved skill needs a date and only then", async () => {
  const { port, calls } = fake(), repo = adminRepository(port, A);
  await assert.rejects(repo.deleteSwimResult({ id: RESULT, version: 1, reason: "  " }), { code: "invalid_input" });
  await assert.rejects(repo.setSwimmerSkill({ swimmerId: CHILD, skill: "flip_turn", status: "achieved" }), { code: "invalid_input" });
  await assert.rejects(repo.setSwimmerSkill({ swimmerId: CHILD, skill: "flip_turn", status: "working_on", achievedOn: "2026-12-01" }), { code: "invalid_input" });
  await repo.setSwimmerSkill({ swimmerId: CHILD, skill: "flip_turn", status: "achieved", achievedOn: "2026-12-01", version: 2 });
  assert.deepEqual(calls.at(-1)?.filters, { p_swimmer: CHILD, p_skill: "flip_turn", p_expected: 2, p_status: "achieved", p_achieved_on: "2026-12-01", p_academy: A });
});

test("season category and competition sex are validated", async () => {
  const { port, calls } = fake(), repo = adminRepository(port, A);
  await assert.rejects(repo.setSeasonCategory({ swimmerId: CHILD, season: "2026-2028", category: "BENJAMINS" }), { code: "invalid_input" });
  await assert.rejects(repo.setSeasonCategory({ swimmerId: CHILD, season: "2026-2027", category: "ESPOIRS" }), { code: "invalid_input" });
  await assert.rejects(repo.saveCompetitionSex({ swimmerId: CHILD, sex: "X" }), { code: "invalid_input" });
  await repo.saveCompetitionSex({ swimmerId: CHILD, sex: "F" });
  assert.equal(calls.at(-1)?.name, "academy_save_competition_sex");
});

test("parents read times and best times through their own role check", async () => {
  const { port, calls } = fake("parent"), repo = parentRepository(port, A);
  await repo.bestTimes(CHILD);
  assert.equal(calls.at(-1)?.name, "academy_best_times");
  await repo.publishedSwimResults(CHILD);
  assert.deepEqual(calls.at(-1)?.filters, { swimmer_id: CHILD, academy_id: A });
  const admin = fake("parent");
  await assert.rejects(adminRepository(admin.port, A).bestTimes(CHILD), { code: "forbidden" });
});
