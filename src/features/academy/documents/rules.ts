// Phase 6.8 registration documents: one catalogue and one status rule, shared by Admin and Parent.
// Pure module (no server or database imports) so it can be unit-tested.

export type StoredDocumentStatus = "received" | "unknown" | "missing" | "rejected";
export type DisplayStatus = "received" | "expiring" | "expired" | "missing" | "rejected" | "unknown";

export const documentCatalogue = [
  { code: "registration_form", label: "Fiche d’inscription", short: "Fiche d’inscription", required: "always", expires: false },
  { code: "certificate", label: "Certificat médical", short: "Certificat médical", required: "always", expires: true },
  { code: "photo_consent", label: "Autorisation de droit à l’image", short: "Droit à l’image", required: "always", expires: false },
  { code: "insurance", label: "Attestation d’assurance", short: "Assurance", required: "always", expires: true },
  { code: "extract", label: "Pièce d’identité ou extrait de naissance", short: "Identité", required: "always", expires: false },
  { code: "guardian_authorization", label: "Autorisation du responsable légal", short: "Autorisation parentale", required: "minor", expires: false },
  { code: "photo", label: "Photo d’identité", short: "Photo", required: "never", expires: false },
] as const;

export type DocumentCode = (typeof documentCatalogue)[number]["code"];
export type CatalogueEntry = (typeof documentCatalogue)[number];
export const documentCodes = documentCatalogue.map(entry => entry.code) as readonly DocumentCode[];
export const expiringDocumentCodes = documentCatalogue.filter(entry => entry.expires).map(entry => entry.code) as readonly DocumentCode[];
export const expiryWindowDays = 30;

export const adminStatusLabels: Record<DisplayStatus, string> = {
  received: "Reçu", expiring: "Expire bientôt", expired: "Expiré", missing: "Manquant", rejected: "Refusé", unknown: "À vérifier",
};
export const parentStatusLabels: Record<DisplayStatus, string> = {
  received: "Reçu", expiring: "Expire bientôt", expired: "Expiré", missing: "Manquant", rejected: "À corriger", unknown: "En cours de vérification",
};
export const storedStatusLabels: Record<StoredDocumentStatus, string> = {
  received: "Reçu", unknown: "À vérifier", missing: "Manquant", rejected: "Refusé",
};

export function catalogueEntry(code: string): CatalogueEntry | undefined {
  return documentCatalogue.find(entry => entry.code === code);
}

const isoDay = /^\d{4}-\d{2}-\d{2}$/;
export function addDays(day: string, days: number): string {
  if (!isoDay.test(day)) throw new RangeError("Invalid day");
  const value = new Date(day + "T00:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** Under 18 on `today`. An unknown birth date counts as a minor, so the authorisation is still asked for. */
export function isMinor(birthDate: string | null | undefined, today: string): boolean {
  if (!birthDate || !isoDay.test(birthDate)) return true;
  const adult = String(Number(birthDate.slice(0, 4)) + 18).padStart(4, "0") + birthDate.slice(4);
  return adult > today;
}

export function isRequired(entry: CatalogueEntry, birthDate: string | null | undefined, today: string): boolean {
  return entry.required === "always" || (entry.required === "minor" && isMinor(birthDate, today));
}

export interface DocumentRecord { document_type: string; status: StoredDocumentStatus; valid_until?: string | null }

/**
 * Displayed status of one document. A document stays valid through its `valid_until` day.
 * Returns null when there is nothing to show (no record and not required).
 */
export function displayStatus(record: DocumentRecord | undefined, required: boolean, today: string): DisplayStatus | null {
  if (!record) return required ? "missing" : null;
  if (record.status !== "received") return record.status;
  const entry = catalogueEntry(record.document_type);
  const until = record.valid_until;
  if (!entry?.expires || !until) return "received";
  if (until < today) return "expired";
  if (until <= addDays(today, expiryWindowDays)) return "expiring";
  return "received";
}

export const actionStatuses: readonly DisplayStatus[] = ["missing", "rejected", "expired", "expiring"];
export const needsAction = (status: DisplayStatus | null) => !!status && actionStatuses.includes(status);

export interface SwimmerDocumentRow {
  code: DocumentCode; label: string; required: boolean; expires: boolean;
  status: DisplayStatus | null; record?: DocumentRecord & { id?: string; row_version?: number; parent_visible?: boolean };
}

/** Admin checklist for one swimmer: every catalogue entry, in catalogue order. */
export function swimmerChecklist<R extends DocumentRecord>(records: readonly R[], birthDate: string | null | undefined, today: string) {
  return documentCatalogue.map(entry => {
    const record = records.find(item => item.document_type === entry.code);
    const required = isRequired(entry, birthDate, today);
    return { code: entry.code, label: entry.label, short: entry.short, required, expires: entry.expires, status: displayStatus(record, required, today), record };
  });
}

export const documentStates = ["all", "action", "review"] as const;
export type DocumentState = (typeof documentStates)[number];

/** Does a swimmer's checklist match the state and type filters? */
export function matchesDocumentFilter(rows: readonly { code: string; status: DisplayStatus | null }[], state: DocumentState, type: string): boolean {
  const scoped = type ? rows.filter(row => row.code === type) : rows;
  if (state === "action") return scoped.some(row => needsAction(row.status));
  if (state === "review") return scoped.some(row => row.status === "unknown");
  return true;
}

export interface ParentDocument { code: DocumentCode; label: string; status: DisplayStatus; statusLabel: string; validUntil: string | null }

/** Parent view: only published records the Parent received, catalogue codes only, never synthesised "missing". */
export function parentDocuments(records: readonly DocumentRecord[], today: string): ParentDocument[] {
  return documentCatalogue.flatMap(entry => {
    const record = records.find(item => item.document_type === entry.code);
    if (!record) return [];
    const status = displayStatus(record, false, today);
    if (!status) return [];
    return [{ code: entry.code, label: entry.label, status, statusLabel: parentStatusLabels[status], validUntil: entry.expires ? record.valid_until ?? null : null }];
  });
}

export function frenchDay(day: string | null | undefined): string {
  if (!day || !isoDay.test(day)) return "";
  return new Intl.DateTimeFormat("fr-TN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(day + "T00:00:00Z"));
}

export interface DocumentSummary { swimmersToRegularize: number; missing: number; expiredOrRejected: number; expiring: number; review: number }

/** Academy-wide counts for the Admin Overview, over non-archived swimmers. */
export function documentSummary(
  swimmerIds: readonly string[],
  records: readonly (DocumentRecord & { swimmer_id: string })[],
  birthDates: readonly { swimmer_id: string; birth_date: string | null }[],
  today: string,
): DocumentSummary {
  const summary: DocumentSummary = { swimmersToRegularize: 0, missing: 0, expiredOrRejected: 0, expiring: 0, review: 0 };
  for (const id of swimmerIds) {
    const checklist = swimmerChecklist(records.filter(item => item.swimmer_id === id), birthDates.find(item => item.swimmer_id === id)?.birth_date ?? null, today);
    if (checklist.some(item => needsAction(item.status))) summary.swimmersToRegularize++;
    for (const item of checklist) {
      if (item.status === "missing") summary.missing++;
      else if (item.status === "expired" || item.status === "rejected") summary.expiredOrRejected++;
      else if (item.status === "expiring") summary.expiring++;
      else if (item.status === "unknown") summary.review++;
    }
  }
  return summary;
}
