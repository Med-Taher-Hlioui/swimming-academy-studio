import type { Month, PaymentStatus, Subscription } from "../../backend/contracts";

export const subscriptionPageSize = 20;
export type PaymentFilter = PaymentStatus | "blank" | "missing" | "all";
export type SubscriptionFilter = "all" | "active" | "upcoming" | "expired" | "review" | "ended";

export interface SubscriptionFilters {
  search: string;
  payment: PaymentFilter;
  lifecycle: SubscriptionFilter;
  plan: string;
  page: number;
}

export function subscriptionFilters(query: Record<string, string | string[] | undefined>): SubscriptionFilters {
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const paymentValue = typeof query.payment === "string" ? query.payment : "all";
  const payment: PaymentFilter = ["paid", "pending", "unpaid", "unknown", "blank", "missing"].includes(paymentValue)
    ? paymentValue as PaymentFilter : "all";
  const lifecycleValue = typeof query.status === "string" ? query.status : "all";
  const lifecycle: SubscriptionFilter = ["active", "upcoming", "expired", "review", "ended"].includes(lifecycleValue)
    ? lifecycleValue as SubscriptionFilter : "all";
  const pageValue = typeof query.page === "string" && /^\d{1,4}$/.test(query.page) ? Number(query.page) : 0;
  return { search, payment, lifecycle, plan: typeof query.planFilter === "string" ? query.planFilter : "", page: Math.min(pageValue, 999) };
}

export function paymentObservation(row: Month | undefined): PaymentStatus | "blank" | "missing" {
  if (!row) return "missing";
  return row.normalized_status ?? "blank";
}

export function sourceMarker(row: Month | undefined): string {
  if (!row) return "Aucune observation";
  if (!row.source_batch_id) return "Saisie manuelle";
  return row.source_code === null ? "Cellule source vide" : `Marqueur source ${row.source_code}`;
}

function hasTermDatesForMonth(subscription: Subscription, year: number, month: number): boolean {
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const end = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  return !!subscription.starts_on && subscription.starts_on < end &&
    (!subscription.ends_before || subscription.ends_before > from);
}

export function coversMonth(subscription: Subscription, year: number, month: number): boolean {
  return subscription.lifecycle === "confirmed" && hasTermDatesForMonth(subscription, year, month);
}

export function subscriptionPeriodState(subscription: Subscription, year: number, month: number): Exclude<SubscriptionFilter, "all"> {
  if (subscription.lifecycle === "review") return "review";
  if (subscription.lifecycle === "ended") return "ended";
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const end = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  if (subscription.starts_on && subscription.starts_on >= end) return "upcoming";
  if (subscription.ends_before && subscription.ends_before <= from) return "expired";
  return "active";
}

export function matchesSubscriptionFilters(
  subscription: Subscription,
  swimmerName: string,
  payment: PaymentStatus | "blank" | "missing",
  filters: SubscriptionFilters,
  year: number,
  month: number,
): boolean {
  const needle = filters.search.toLocaleLowerCase("fr");
  return (!needle || swimmerName.toLocaleLowerCase("fr").includes(needle)) &&
    (filters.payment === "all" || filters.payment === payment) &&
    (filters.lifecycle === "all" || filters.lifecycle === subscriptionPeriodState(subscription, year, month)) &&
    (!filters.plan || filters.plan === subscription.plan_id);
}

export function subscriptionFinancialSummary(subscriptions: readonly Subscription[], months: readonly Month[], year: number, month: number) {
  const mills = (value: string) => Math.round(Number(value) * 1000);
  const bySubscription = new Map(subscriptions.map((row) => [row.id, row]));
  const eligible = subscriptions.filter((row) => coversMonth(row, year, month));
  const expectedMonthlyMills = eligible.reduce((sum, row) => sum + mills(row.monthly_price_tnd), 0);
  let paidIndicationMills = 0;
  let pendingIndicationMills = 0;
  let unpaidIndicationMills = 0;
  let unknown = 0;
  let blank = 0;
  let missing = 0;
  const monthlyStatusCounts = { paid: 0, pending: 0, unpaid: 0, unknown: 0, blank: 0 };
  for (const row of months) {
    if (row.billing_year !== year || row.billing_month !== month) continue;
    const subscription = bySubscription.get(row.subscription_id);
    if (!subscription) continue;
    const hasAmountBasis = subscription.lifecycle !== "review" && hasTermDatesForMonth(subscription, year, month);
    if (row.normalized_status === "paid") { if (hasAmountBasis) paidIndicationMills += mills(subscription.monthly_price_tnd); monthlyStatusCounts.paid += 1; }
    else if (row.normalized_status === "pending") { if (hasAmountBasis) pendingIndicationMills += mills(subscription.monthly_price_tnd); monthlyStatusCounts.pending += 1; }
    else if (row.normalized_status === "unpaid") { if (hasAmountBasis) unpaidIndicationMills += mills(subscription.monthly_price_tnd); monthlyStatusCounts.unpaid += 1; }
    else if (row.normalized_status === "unknown") { unknown += 1; monthlyStatusCounts.unknown += 1; }
    else { blank += 1; monthlyStatusCounts.blank += 1; }
  }
  const recorded = new Set(months.filter((row) => row.billing_year === year && row.billing_month === month).map((row) => row.subscription_id));
  missing = eligible.reduce((sum, row) => sum + (recorded.has(row.id) ? 0 : 1), 0);
  const noStartDate = subscriptions.filter((row) => row.lifecycle === "confirmed" && !row.starts_on).length;
  return { expectedMonthlyTnd: expectedMonthlyMills / 1000, eligibleCount: eligible.length,
    paidIndicationTnd: paidIndicationMills / 1000, pendingIndicationTnd: pendingIndicationMills / 1000,
    unpaidIndicationTnd: unpaidIndicationMills / 1000, unknown, blank, missing, noStartDate, monthlyStatusCounts };
}

export function correctedSubscriptionPage(page: number, total: number): number {
  const lastPage = Math.max(0, Math.ceil(total / subscriptionPageSize) - 1);
  return Math.min(Math.max(0, page), lastPage);
}
