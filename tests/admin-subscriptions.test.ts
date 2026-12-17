import assert from "node:assert/strict";
import { test } from "node:test";
import type { Month, Subscription } from "../src/features/academy/backend/contracts";
import type { Tnd } from "../src/features/academy/backend/validation";
import { correctedSubscriptionPage, coversMonth, matchesSubscriptionFilters, paymentObservation, sourceMarker, subscriptionFinancialSummary, subscriptionFilters, subscriptionPeriodState, subscriptionPageSize } from "../src/features/academy/admin/subscriptions/model";

const subscription = (overrides: Partial<Subscription> = {}): Subscription => ({
  id: "sub-a", swimmer_id: "swimmer-a", plan_id: "plan-a", monthly_price_tnd: "120.000" as Tnd, starts_on: "2026-06-01", ends_before: null,
  lifecycle: "confirmed", parent_visible: false, row_version: 1, ...overrides,
});
const month = (overrides: Partial<Month> = {}): Month => ({
  id: "month-a", subscription_id: "sub-a", billing_year: 2026, billing_month: 6, normalized_status: "paid",
  source_batch_id: "batch-a", source_code: "P", parent_visible: false, row_version: 1, correction_reason: null, ...overrides,
});

test("source and operational month states distinguish paid, pending, unpaid, unknown, blank and missing", () => {
  assert.deepEqual(["paid", "pending", "unpaid", "unknown"].map((status) => paymentObservation(month({ normalized_status: status as Month["normalized_status"] }))), ["paid", "pending", "unpaid", "unknown"]);
  assert.equal(paymentObservation(month({ normalized_status: null, source_code: null })), "blank");
  assert.equal(paymentObservation(undefined), "missing");
  for (const code of ["P", "A", "NP", "-"]) assert.equal(sourceMarker(month({ source_code: code })), `Marqueur source ${code}`);
  assert.equal(sourceMarker(month({ source_code: "-" })), "Marqueur source -");
  assert.equal(sourceMarker(month({ source_code: null })), "Cellule source vide");
  assert.equal(sourceMarker(undefined), "Aucune observation");
});

test("subscription period scope respects exclusive dates and lifecycle", () => {
  assert.equal(coversMonth(subscription(), 2026, 6), true);
  assert.equal(coversMonth(subscription({ ends_before: "2026-06-01" }), 2026, 6), false);
  assert.equal(coversMonth(subscription({ starts_on: "2026-07-01" }), 2026, 6), false);
  assert.equal(coversMonth(subscription({ lifecycle: "ended", ends_before: "2026-08-01" }), 2026, 6), false);
  assert.equal(subscriptionPeriodState(subscription({ starts_on: "2026-07-01" }), 2026, 6), "upcoming");
  assert.equal(subscriptionPeriodState(subscription({ ends_before: "2026-06-01" }), 2026, 6), "expired");
  assert.equal(subscriptionPeriodState(subscription({ lifecycle: "review" }), 2026, 6), "review");
});

test("directory filters validate state, plan, period status and bounded pagination", () => {
  const filters = subscriptionFilters({ q: "  Lina  ", payment: "missing", status: "active", planFilter: "plan-a", page: "5" });
  assert.deepEqual(filters, { search: "Lina", payment: "missing", lifecycle: "active", plan: "plan-a", page: 5 });
  assert.equal(matchesSubscriptionFilters(subscription(), "Lina Exemple", "missing", filters, 2026, 6), true);
  assert.equal(matchesSubscriptionFilters(subscription(), "Lina Exemple", "paid", filters, 2026, 6), false);
  assert.equal(subscriptionFilters({ payment: "forged", status: "invalid", page: "-1" }).payment, "all");
  assert.equal(subscriptionFilters({ q: "x".repeat(100) }).search.length, 80);
  assert.equal(subscriptionPageSize, 20);
  assert.equal(correctedSubscriptionPage(10, 21), 1);
  assert.equal(correctedSubscriptionPage(0, 0), 0);
});

test("monthly financial indicators exclude unknown, blank and missing from amounts", () => {
  const records = [subscription(), subscription({ id: "sub-b", swimmer_id: "swimmer-b", monthly_price_tnd: "75.000" as Tnd }),
    subscription({ id: "sub-c", swimmer_id: "swimmer-c", monthly_price_tnd: "80.000" as Tnd, lifecycle: "review" }),
    subscription({ id: "sub-d", swimmer_id: "swimmer-d", monthly_price_tnd: "99.000" as Tnd, starts_on: null })];
  const observations = [
    month({ subscription_id: "sub-a", normalized_status: "paid" }),
    month({ id: "month-b", subscription_id: "sub-b", normalized_status: "unpaid", source_code: "NP" }),
    month({ id: "month-c", subscription_id: "sub-c", normalized_status: "pending", source_code: "A" }),
    month({ id: "month-d", subscription_id: "sub-d", normalized_status: "unknown", source_code: "-" }),
    month({ id: "month-e", subscription_id: "sub-a", billing_month: 5, normalized_status: "unknown" }),
  ];
  const summary = subscriptionFinancialSummary(records, observations, 2026, 6);
  assert.equal(summary.expectedMonthlyTnd, 195);
  assert.equal(summary.eligibleCount, 2);
  assert.equal(summary.paidIndicationTnd, 120);
  assert.equal(summary.unpaidIndicationTnd, 75);
  assert.equal(summary.pendingIndicationTnd, 0);
  assert.equal(summary.unknown, 1);
  assert.equal(summary.missing, 0);
  assert.equal(summary.noStartDate, 1);
});

test("missing months remain separate from recorded blank and statuses on non-current terms", () => {
  const records = [subscription(), subscription({ id: "sub-b", swimmer_id: "swimmer-b" }), subscription({ id: "sub-c", swimmer_id: "swimmer-c", lifecycle: "ended", ends_before: "2026-07-01" })];
  const observations = [month({ subscription_id: "sub-a", normalized_status: null, source_code: null }), month({ id: "month-c", subscription_id: "sub-c", normalized_status: "paid" })];
  const summary = subscriptionFinancialSummary(records, observations, 2026, 6);
  assert.equal(summary.blank, 1);
  assert.equal(summary.missing, 1);
  assert.equal(summary.paidIndicationTnd, 120);
});
