import { academyDay } from "../management-rules";

export const frenchMonths = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
export const billingStates = [
  { key: "paid", label: "Payé", tone: "success" },
  { key: "pending", label: "En attente", tone: "warning" },
  { key: "unpaid", label: "Impayé", tone: "danger" },
  { key: "unknown", label: "Inconnu", tone: "neutral" },
  { key: "blank", label: "Valeur vide enregistrée", tone: "neutral" },
] as const;

export function reportingPeriod(query: Record<string, string | string[] | undefined>, now = new Date()) {
  const today = academyDay(now);
  const month = typeof query.month === "string" && /^(?:[1-9]|1[0-2])$/.test(query.month)
    ? Number(query.month) : Number(today.slice(5, 7));
  const year = typeof query.year === "string" && /^[1-9][0-9]{3}$/.test(query.year) && query.year !== "9999"
    ? Number(query.year) : Number(today.slice(0, 4));
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const end = `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, "0")}-01`;
  return { year, month, today, start, end, label: `${frenchMonths[month - 1]} ${year}` };
}
