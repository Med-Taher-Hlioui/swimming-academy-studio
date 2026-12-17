// Phase 10 Parent notifications: builds the in-app feed from data the parent can already read.
// Pure module. Keys are stable so a read mark keeps applying; a new cause gives a new, unread key.
import { familyAlerts, type Mark, type RadarSession, type RadarSettings } from "../radar/rules";
import { parentDocuments, frenchDay, type DocumentRecord } from "../documents/rules";

export type FeedKind = "note" | "absence" | "document";
/** `date` is the day shown; `at` orders the feed (exact publication time for notes, the day at noon otherwise). */
export interface FeedItem { key: string; kind: FeedKind; swimmerId: string; swimmerName: string; date: string; at: string; title: string; body: string; unread: boolean }
export const feedKindLabels: Record<FeedKind, string> = { note: "Note du coach", absence: "Présence", document: "Document" };
export const keyPattern = /^(note|absence|document):[A-Za-z0-9:_-]{1,200}$/;

/** A feed item before read state; `at` defaults to the day at noon. */
type Draft = Omit<FeedItem, "unread" | "at"> & { at?: string };
export interface FeedNote { id: string; swimmer_id: string; body: string; published_at: string }
export interface ChildAttendance { session_id: string; session_date: string; status: string; group_name: string; mark: Mark | null }
export interface FeedChild { id: string; name: string; attendance: readonly ChildAttendance[]; documents: readonly DocumentRecord[] }

const shortDay = (day: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));
const monthName = (month: string) => new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(new Date(month + "-01T12:00:00Z"));
const excerpt = (text: string, size = 140) => { const clean = text.replace(/\s+/g, " ").trim(); return clean.length > size ? clean.slice(0, size - 1).trimEnd() + "…" : clean; };
const list = (items: string[]) => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} et ${items.at(-1)}`;

export function noteItems(notes: readonly FeedNote[], children: readonly { id: string; name: string }[]): Draft[] {
  return notes.flatMap(note => {
    const child = children.find(item => item.id === note.swimmer_id);
    return child ? [{ key: `note:${note.id}`, kind: "note" as const, swimmerId: child.id, swimmerName: child.name, date: note.published_at.slice(0, 10), at: new Date(note.published_at).toISOString(),
      title: `Nouvelle note pour ${child.name}`, body: excerpt(note.body) }] : [];
  });
}

/** Same rules as the Admin radar (decision A): streak of absences (an excused mark ends it) or a low monthly rate. */
export function absenceItems(child: FeedChild, settings: RadarSettings, today: string): Draft[] {
  const sessions: RadarSession[] = child.attendance.map(row => ({ id: row.session_id, group_id: "", group_name_snapshot: row.group_name, session_date: row.session_date,
    status: row.status as RadarSession["status"], coaches: [], roster: [{ swimmer_id: child.id, swimmer_name_snapshot: child.name, withdrawn_at: null, mark: row.mark }] }));
  return familyAlerts(sessions, settings, today).map(alert => alert.kind === "consecutive_absences"
    ? { key: `absence:${child.id}:streak:${alert.key}`, kind: "absence" as const, swimmerId: child.id, swimmerName: child.name, date: alert.absenceDates.at(-1) ?? today,
        title: `${child.name} : ${alert.absenceDates.length} absences de suite`,
        body: `Absences enregistrées le ${list(alert.absenceDates.map(shortDay))}. N’hésitez pas à prévenir l’académie en cas d’empêchement.` }
    : { key: `absence:${child.id}:rate:${alert.key}`, kind: "absence" as const, swimmerId: child.id, swimmerName: child.name, date: today,
        title: `${child.name} : assiduité de ${alert.tally?.rate ?? 0} % en ${monthName(alert.key)}`,
        body: `${alert.tally?.present ?? 0} présence(s) sur ${alert.tally?.marked ?? 0} séance(s) renseignée(s) ce mois-ci.` });
}

/** Published documents only (decision A): expired, expiring within 30 days, missing or refused. */
export function documentItems(child: FeedChild, today: string): Draft[] {
  return parentDocuments(child.documents, today).flatMap(document => {
    const base = { kind: "document" as const, swimmerId: child.id, swimmerName: child.name, date: today,
      key: `document:${child.id}:${document.code}:${document.status}:${document.validUntil ?? "none"}` };
    switch (document.status) {
      case "expiring": return [{ ...base, title: `${document.label} de ${child.name} : expire bientôt`, body: `Valable jusqu’au ${frenchDay(document.validUntil)}. Pensez à fournir le nouveau document.` }];
      case "expired": return [{ ...base, title: `${document.label} de ${child.name} : expiré`, body: `Arrivé à échéance le ${frenchDay(document.validUntil)}. Merci de fournir un document à jour.` }];
      case "missing": return [{ ...base, title: `${document.label} de ${child.name} : à fournir`, body: "L’académie indique que ce document n’a pas encore été reçu." }];
      case "rejected": return [{ ...base, title: `${document.label} de ${child.name} : à refaire`, body: "L’académie n’a pas pu valider ce document. Contactez-la pour en savoir plus." }];
      default: return [];
    }
  });
}

/** The whole feed, newest first, with read state applied. */
export function buildFeed(input: { notes: readonly FeedNote[]; children: readonly FeedChild[]; settings: RadarSettings; today: string; read: readonly string[] }) {
  const read = new Set(input.read);
  const items = [
    ...noteItems(input.notes, input.children),
    ...input.children.flatMap(child => [...absenceItems(child, input.settings, input.today), ...documentItems(child, input.today)]),
  ].filter(item => keyPattern.test(item.key)).map(item => ({ ...item, at: item.at ?? item.date + "T12:00:00.000Z", unread: !read.has(item.key) }));
  const order: Record<FeedKind, number> = { absence: 0, document: 1, note: 2 };
  items.sort((a, b) => b.at.localeCompare(a.at) || order[a.kind] - order[b.kind] || a.key.localeCompare(b.key));
  return { items, unread: items.filter(item => item.unread).length };
}

/** Keys from a "mark as read" form: only well-formed keys, deduplicated, at most 200. */
export function readKeysFromForm(values: readonly unknown[]) {
  return [...new Set(values.filter((value): value is string => typeof value === "string" && keyPattern.test(value)))].slice(0, 200);
}
