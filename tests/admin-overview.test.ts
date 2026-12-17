import assert from "node:assert/strict";
import { test } from "node:test";
import { billingStates, reportingPeriod } from "../src/features/academy/admin/overview/model";
import { createClient } from "@supabase/supabase-js";
import { loadOverviewActivity } from "../src/features/academy/admin/overview/activity";

test("Overview defaults to the current month in Tunis including a UTC month boundary", () => {
  const result = reportingPeriod({}, new Date("2026-10-31T23:30:00Z"));
  assert.equal(result.month, 11);
  assert.equal(result.year, 2026);
  assert.equal(result.start, "2026-11-01");
  assert.equal(result.end, "2026-12-01");
  assert.equal(result.label, "Novembre 2026");
});
test("Overview validates URL periods and preserves explicitly selected historical months", () => {
  const now = new Date("2026-11-14T12:00:00Z");
  const december = reportingPeriod({month:"12",year:"2025"}, now);
  assert.equal(december.start, "2025-12-01");
  assert.equal(december.end, "2026-01-01");
  for (const query of [{month:"0",year:"bad"},{month:["6"],year:["2020"]},{month:"13",year:"9999"}]) {
    const result = reportingPeriod(query, now);
    assert.equal(result.month, 11);
    assert.equal(result.year, 2026);
  }
});
test("Overview preserves paid, pending, unpaid, unknown and recorded blank observations", () => {
  assert.deepEqual(billingStates.map(state => state.key), ["paid","pending","unpaid","unknown","blank"]);
  assert.equal(new Set(billingStates.map(state => state.label)).size, 5);
  assert.equal(billingStates.find(state => state.key === "paid")?.tone, "success");
  assert.equal(billingStates.find(state => state.key === "unpaid")?.tone, "danger");
});

test("attendance summary pins tenant and dates, excludes withdrawals/cancellations and retains unmarked", async () => {
  const requests: URL[] = [];
  const academy = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
  const client = createClient("http://127.0.0.1:58321", "synthetic-key", {
    auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async input => {
      const url=new URL(String(input)); requests.push(url);
      const state=url.searchParams.get("attendance.status");
      const total=url.pathname.endsWith("/sessions") ? 3 : state ? ({"eq.present":4,"eq.absent":2,"eq.excused":1}[state] ?? 0) : 9;
      return new Response(null,{status:200,headers:{"content-range":`0-0/${total}`}});
    }},
  });
  assert.deepEqual(await loadOverviewActivity(client,academy,"2026-11-01","2026-12-01"),
    {sessions:3,roster:9,present:4,absent:2,excused:1,unmarked:2});
  assert.equal(requests.length,5);
  for(const url of requests) {
    assert.equal(url.searchParams.get("academy_id"),`eq.${academy}`);
    const joined=url.pathname.endsWith("/session_roster");
    const prefix=joined?"sessions.":"";
    assert.deepEqual(url.searchParams.getAll(prefix+"session_date"),["gte.2026-11-01","lt.2026-12-01"]);
    assert.equal(url.searchParams.get(prefix+"status"),"neq.cancelled");
    if(joined) {
      assert.equal(url.searchParams.get("withdrawn_at"),"is.null");
      assert.equal(url.searchParams.get("sessions.academy_id"),`eq.${academy}`);
    }
    if(url.searchParams.has("attendance.status"))assert.equal(url.searchParams.get("attendance.academy_id"),`eq.${academy}`);
  }
});

test("failed or missing attendance counts fail visibly instead of becoming zero", async () => {
  for(const response of [new Response(null,{status:500}),new Response(null,{status:200})]) {
    const client=createClient("http://127.0.0.1:58321","synthetic-key",{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async()=>response.clone()}});
    await assert.rejects(loadOverviewActivity(client,"aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa","2026-11-01","2026-12-01"),{code:"unavailable"});
  }
});
