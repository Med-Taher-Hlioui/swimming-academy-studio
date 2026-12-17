import type { ParentSessionRecord } from "./access";

export type ParentSection = "home" | "children" | "schedule" | "attendance" | "progress" | "subscriptions" | "notifications";
export const parentSections: { id: ParentSection; label: string }[] = [
  { id: "home", label: "Accueil" }, { id: "children", label: "Mes enfants" },
  { id: "schedule", label: "Planning" }, { id: "attendance", label: "Présences" }, { id: "progress", label: "Progrès" },
  { id: "subscriptions", label: "Abonnements" }, { id: "notifications", label: "Notifications" },
];
export function parentSection(value: unknown): ParentSection {
  return parentSections.some((section) => section.id === value) ? value as ParentSection : "home";
}
export function selectedPeriod(year: unknown, month: unknown, today: string) {
  const current = new Date(`${today}T12:00:00Z`);
  const parsedYear = typeof year === "string" && /^\d{4}$/.test(year) ? Number(year) : current.getUTCFullYear();
  const parsedMonth = typeof month === "string" && /^(?:[1-9]|1[0-2])$/.test(month) ? Number(month) : current.getUTCMonth() + 1;
  const safeYear = Math.min(current.getUTCFullYear() + 1, Math.max(current.getUTCFullYear() - 5, parsedYear));
  return { year: safeYear, month: parsedMonth };
}
export function isInPeriod(date: string, year: number, month: number) {
  return date.slice(0, 7) === `${year}-${String(month).padStart(2, "0")}`;
}
export function attendanceSummary(rows: ParentSessionRecord[], year: number, month: number) {
  const summary = { sessions: 0, present: 0, absent: 0, excused: 0, unmarked: 0, rate: null as number | null };
  for (const row of rows) {
    const session = row.sessions;
    if (session.status === "cancelled" || !isInPeriod(session.session_date, year, month)) continue;
    summary.sessions++;
    const mark = Array.isArray(session.attendance) ? session.attendance[0] : session.attendance;
    if (mark?.status === "present") summary.present++;
    else if (mark?.status === "absent") summary.absent++;
    else if (mark?.status === "excused") summary.excused++;
    else summary.unmarked++;
  }
  const marked = summary.present + summary.absent + summary.excused;
  summary.rate = marked ? Math.round(summary.present / marked * 100) : null;
  return summary;
}
export function attendanceStatus(status: "present" | "absent" | "excused" | null | undefined) {
  return status === "present" ? "Présent" : status === "absent" ? "Absent" : status === "excused" ? "Excusé" : "Non renseigné";
}
export function paymentStatus(status: string | null | undefined, observationExists: boolean) {
  if (!observationExists) return "Aucune observation publiée";
  if (status === null) return "Valeur source vide";
  if (status === "paid") return "Payé";
  if (status === "pending") return "En attente";
  if (status === "unpaid") return "Non payé";
  return "Inconnu";
}
