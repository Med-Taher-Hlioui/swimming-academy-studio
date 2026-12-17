import { levels } from "../../backend/validation";

export const swimmerPageSize = 25;
export const swimmerStatuses = ["current", "active", "trial", "archived", "all"] as const;
export type SwimmerStatusFilter = (typeof swimmerStatuses)[number];

export function swimmerFilters(input: {
  q?: string | string[];
  level?: string | string[];
  status?: string | string[];
  page?: string | string[];
}) {
  const first = (value: string | string[] | undefined) => Array.isArray(value) ? "" : value ?? "";
  const rawLevel = first(input.level);
  const rawStatus = first(input.status);
  const rawPage = first(input.page);
  return {
    search: first(input.q).trim().slice(0, 80),
    level: levels.some((value) => value === rawLevel) ? rawLevel : "",
    status: swimmerStatuses.some((value) => value === rawStatus) ? rawStatus as SwimmerStatusFilter : "current",
    page: /^\d{1,4}$/.test(rawPage) ? Number(rawPage) : 0,
  };
}

export function correctedSwimmerPage(page: number, total: number, pageSize = swimmerPageSize) {
  return page > 0 && page * pageSize >= total ? Math.max(0, Math.ceil(total / pageSize) - 1) : page;
}
