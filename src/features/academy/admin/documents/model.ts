import { documentCodes, documentStates, type DocumentState } from "../../documents/rules";

export const documentPageSize = 25;
type Input = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => Array.isArray(value) ? "" : value ?? "";
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** URL filters for /admin/documents. Unknown or repeated values fall back to safe defaults. */
export function documentFilters(input: Input) {
  const state = first(input.state), type = first(input.type), group = first(input.group), page = first(input.page);
  return {
    search: first(input.q).trim().slice(0, 80),
    state: (documentStates as readonly string[]).includes(state) ? state as DocumentState : "action" as DocumentState,
    type: (documentCodes as readonly string[]).includes(type) ? type : "",
    group: uuidPattern.test(group) ? group.toLowerCase() : "",
    page: /^\d{1,4}$/.test(page) ? Number(page) : 0,
  };
}
export type DocumentFilters = ReturnType<typeof documentFilters>;

/** Accent- and case-insensitive name matching ("Élodie" matches "elodie"). */
export function normalizeName(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");
}

/** 25-row window; a page past the end falls back to the last page. */
export function pageWindow<T>(items: readonly T[], page: number, size = documentPageSize) {
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const safe = Math.min(Math.max(0, page), pageCount - 1);
  return { rows: items.slice(safe * size, safe * size + size), page: safe, pageCount };
}

/** Query string for links inside the Documents page, without empty values. */
export function documentHref(filters: DocumentFilters, extra: Record<string, string> = {}) {
  const query = new URLSearchParams();
  if (filters.search) query.set("q", filters.search);
  if (filters.state !== "action") query.set("state", filters.state);
  if (filters.type) query.set("type", filters.type);
  if (filters.group) query.set("group", filters.group);
  if (filters.page) query.set("page", String(filters.page));
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  const text = query.toString();
  return "/admin/documents" + (text ? "?" + text : "");
}
