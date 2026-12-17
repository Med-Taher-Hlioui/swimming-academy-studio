import assert from "node:assert/strict";
import { test } from "node:test";
import type { AcademyPort, Filters } from "../src/features/academy/backend/access";
import { adminRepository, parentRepository } from "../src/features/academy/backend/repositories";
import {
  addDays, adminStatusLabels, catalogueEntry, displayStatus, documentCatalogue, documentSummary, isMinor, matchesDocumentFilter,
  parentDocuments, parentStatusLabels, swimmerChecklist, type DisplayStatus, type DocumentRecord,
} from "../src/features/academy/documents/rules";
import { documentFilters, documentHref, normalizeName, pageWindow } from "../src/features/academy/admin/documents/model";

const TODAY = "2026-12-12";
const A = "aaaaaaaa-0000-4000-8000-000000000001", USER = "cccccccc-0000-4000-8000-000000000003";
const CHILD = "dddddddd-0000-4000-8000-000000000004", MEMBERSHIP = "eeeeeeee-0000-4000-8000-000000000005";
const received = (document_type: string, valid_until: string | null = null): DocumentRecord => ({ document_type, status: "received", valid_until });

function fake(role = "admin") {
  const calls: { name: string; filters: Filters; columns?: string }[] = [];
  const port: AcademyPort = {
    identity: async () => ({ id: USER, verified: true }),
    async rows<T>(name: string, columns: string, filters: Filters) {
      calls.push({ name, filters, columns });
      const values = name === "academy_memberships"
        ? filters.academy_id === A && filters.profile_id === USER && filters.role === role && filters.status === "active" ? [{ id: MEMBERSHIP }] : []
        : name === "academies" && filters.id === A ? [{ id: A }] : [];
      return values as T[];
    },
    async count(name, filters) { calls.push({ name, filters }); return 0; },
    async rpc<T>(name: string, filters: Filters, columns?: string) {
      calls.push({ name, filters, columns });
      return (name.startsWith("academy_parent_") ? [] : CHILD) as T;
    },
  };
  return { port, calls };
}

test("expiry boundaries: valid through the date, expiring within 30 days, expired the day after", () => {
  assert.equal(displayStatus(received("certificate", TODAY), true, TODAY), "expiring");
  assert.equal(displayStatus(received("certificate", addDays(TODAY, -1)), true, TODAY), "expired");
  assert.equal(displayStatus(received("insurance", addDays(TODAY, 30)), true, TODAY), "expiring");
  assert.equal(displayStatus(received("insurance", addDays(TODAY, 31)), true, TODAY), "received");
  assert.equal(displayStatus(received("certificate"), true, TODAY), "received");
  assert.equal(displayStatus(received("photo_consent", "2020-01-01"), true, TODAY), "received", "non-expiring types ignore any date");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("stored statuses pass through; a required document without a record is missing", () => {
  for (const status of ["missing", "rejected", "unknown"] as const)
    assert.equal(displayStatus({ document_type: "certificate", status, valid_until: "2020-01-01" }, true, TODAY), status);
  assert.equal(displayStatus(undefined, true, TODAY), "missing");
  assert.equal(displayStatus(undefined, false, TODAY), null);
});

test("guardian authorisation is required for minors and unknown birth dates only", () => {
  assert.equal(isMinor("2010-03-04", TODAY), true);
  assert.equal(isMinor("2008-12-12", TODAY), false, "turns 18 today");
  assert.equal(isMinor("2008-12-13", TODAY), true);
  assert.equal(isMinor(null, TODAY), true);
  const status = (birth: string | null) => swimmerChecklist([], birth, TODAY).find(item => item.code === "guardian_authorization")?.status;
  assert.equal(status("1990-01-01"), null);
  assert.equal(status("2015-01-01"), "missing");
  assert.equal(status(null), "missing");
});

test("the checklist covers the whole catalogue in order; the optional photo is not missing", () => {
  const checklist = swimmerChecklist([received("certificate", "2027-06-30")], "1990-01-01", TODAY);
  assert.deepEqual(checklist.map(item => item.code), documentCatalogue.map(entry => entry.code));
  assert.equal(checklist.length, 7);
  assert.equal(checklist.find(item => item.code === "photo")?.status, null);
  assert.equal(checklist.find(item => item.code === "certificate")?.status, "received");
  assert.deepEqual(checklist.filter(item => item.status === "missing").map(item => item.code),
    ["registration_form", "photo_consent", "insurance", "extract"]);
});

test("'À régulariser' matches missing, rejected, expired and expiring only; filters can target one document", () => {
  const row = (status: DisplayStatus | null, code = "certificate") => [{ code, status }];
  for (const status of ["missing", "rejected", "expired", "expiring"] as const) assert.equal(matchesDocumentFilter(row(status), "action", ""), true, status);
  for (const status of ["received", "unknown", null] as const) assert.equal(matchesDocumentFilter(row(status), "action", ""), false, String(status));
  assert.equal(matchesDocumentFilter(row("unknown"), "review", ""), true);
  assert.equal(matchesDocumentFilter(row("missing", "insurance"), "action", "certificate"), false);
  assert.equal(matchesDocumentFilter(row("missing", "insurance"), "action", "insurance"), true);
  assert.equal(matchesDocumentFilter(row("received"), "all", ""), true);
});

test("Parent view keeps only published catalogue records and never invents a missing document", () => {
  const result = parentDocuments([
    received("certificate", addDays(TODAY, 10)), { document_type: "photo_consent", status: "rejected", valid_until: null },
    received("mystery_code"), received("extract", "2027-01-01"),
  ], TODAY);
  assert.deepEqual(result.map(item => [item.code, item.status, item.statusLabel, item.validUntil]), [
    ["certificate", "expiring", "Expire bientôt", addDays(TODAY, 10)],
    ["photo_consent", "rejected", "À corriger", null],
    ["extract", "received", "Reçu", null],
  ]);
  assert.deepEqual(parentDocuments([], TODAY), []);
});

test("academy summary counts swimmers to regularise and each kind of status", () => {
  const records = [
    { swimmer_id: "s1", ...received("registration_form") }, { swimmer_id: "s1", ...received("certificate", addDays(TODAY, -3)) },
    { swimmer_id: "s1", ...received("photo_consent") }, { swimmer_id: "s1", ...received("insurance", addDays(TODAY, 5)) },
    { swimmer_id: "s1", document_type: "extract", status: "unknown" as const, valid_until: null },
  ];
  const summary = documentSummary(["s1", "s2"], records, [{ swimmer_id: "s1", birth_date: "1990-01-01" }], TODAY);
  assert.deepEqual(summary, { swimmersToRegularize: 2, missing: 6, expiredOrRejected: 1, expiring: 1, review: 1 });
});

test("every catalogue code and status has a French label", () => {
  for (const entry of documentCatalogue) {
    assert.ok(entry.label && entry.short, entry.code);
    assert.equal(catalogueEntry(entry.code), entry);
  }
  for (const status of ["received", "expiring", "expired", "missing", "rejected", "unknown"] as const) {
    assert.ok(adminStatusLabels[status]); assert.ok(parentStatusLabels[status]);
  }
});

test("document page filters fail closed to safe defaults and keep links clean", () => {
  assert.deepEqual(documentFilters({ q: "  Lina ", state: "review", type: "insurance", group: "AAAAAAAA-0000-4000-8000-000000000001", page: "2" }),
    { search: "Lina", state: "review", type: "insurance", group: "aaaaaaaa-0000-4000-8000-000000000001", page: 2 });
  assert.deepEqual(documentFilters({ q: ["x", "y"], state: "foreign", type: "passport", group: "not-a-uuid", page: "-1" }),
    { search: "", state: "action", type: "", group: "", page: 0 });
  assert.equal(documentHref(documentFilters({})), "/admin/documents");
  assert.equal(documentHref(documentFilters({ state: "all", q: "Élodie" }), { swimmer: CHILD }), `/admin/documents?q=%C3%89lodie&state=all&swimmer=${CHILD}`);
  assert.equal(normalizeName("Élodie"), "elodie");
  const window = pageWindow(Array.from({ length: 51 }, (_, i) => i), 9);
  assert.deepEqual([window.page, window.pageCount, window.rows.length], [2, 3, 1]);
});

test("expiry writes pin the academy, need a version and accept only expiring document types", async () => {
  const { port, calls } = fake();
  const repo = adminRepository(port, A);
  await repo.saveDocumentExpiry({ swimmerId: CHILD, type: "certificate", version: 3, validUntil: "2027-06-30", p_academy: "forged" });
  assert.equal(calls.at(-1)?.name, "academy_save_document_expiry");
  assert.deepEqual(calls.at(-1)?.filters, { p_academy: A, p_swimmer: CHILD, p_type: "certificate", p_expected: 3, p_valid_until: "2027-06-30" });
  await repo.saveDocumentExpiry({ swimmerId: CHILD, type: "insurance", version: 1, validUntil: null });
  assert.equal(calls.at(-1)?.filters.p_valid_until, null);
  assert.throws(() => repo.saveDocumentExpiry({ swimmerId: CHILD, type: "photo_consent", version: 1, validUntil: "2027-01-01" }), { field: "documentType" });
  assert.throws(() => repo.saveDocumentExpiry({ swimmerId: CHILD, type: "certificate", validUntil: "2027-01-01" }), { field: "version" });
  assert.throws(() => repo.saveDocumentExpiry({ swimmerId: CHILD, type: "certificate", version: 1, validUntil: "31/12/2027" }));
});

test("Parent document reads use the published projection with expiry, scoped to the academy and child", async () => {
  const { port, calls } = fake("parent");
  const details = await parentRepository(port, A).publishedChildDetails(CHILD);
  assert.deepEqual(details.documents, []);
  const call = calls.find(item => item.name === "academy_parent_document_statuses");
  assert.deepEqual(call?.filters, { p_swimmer: CHILD, p_academy: A });
  assert.equal(call?.columns, "document_type,status,valid_until");
  assert.equal(calls.some(item => item.name === "academy_parent_documents"), false);
});
