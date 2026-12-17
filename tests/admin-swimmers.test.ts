import assert from "node:assert/strict";
import { test } from "node:test";
import { correctedSwimmerPage, swimmerFilters, swimmerPageSize } from "../src/features/academy/admin/swimmers/model";

test("swimmer directory normalizes supported search, level, status and page filters", () => {
  assert.deepEqual(swimmerFilters({ q:"  Lina  ", level:"beginner", status:"archived", page:"2" }), {
    search:"Lina", level:"beginner", status:"archived", page:2,
  });
});

test("invalid and repeated query parameters fail closed to safe directory defaults", () => {
  assert.deepEqual(swimmerFilters({ q:["private", "other"], level:"unknown", status:"foreign", page:"-1" }), {
    search:"", level:"", status:"current", page:0,
  });
  assert.equal(swimmerFilters({ q:"x".repeat(100) }).search.length, 80);
});

test("directory paging uses 25-row windows and clamps stale pages after filtering", () => {
  assert.equal(swimmerPageSize, 25);
  assert.equal(correctedSwimmerPage(4, 51), 2);
  assert.equal(correctedSwimmerPage(2, 50), 1);
  assert.equal(correctedSwimmerPage(0, 0), 0);
});
