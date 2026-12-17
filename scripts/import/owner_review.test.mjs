import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { readiness } from "./review_readiness.mjs";

const context = { structuredClone };
runInNewContext(readFileSync(new URL("./owner_review.js", import.meta.url), "utf8"), context);
const { assessRow, validateLoaded } = context.SharkReview;

function fixture() {
  const cells = {};
  for (const column of "KLMNOP") cells[column] = { raw: "P" };
  cells.H = { raw: "60" };
  const source = { row: 2, cells, issues: [], duplicateRows: [] };
  return { format: "shark-owner-review-v1", referenceDate: "2026-11-14", source: { sha256: "a".repeat(64) },
    phoneCountry: null, preStartPolicy: "exclude_pre_start", originalRows: [source],
    ownerApprovals: { preStartPayment: { approved: true, cells: [] } },
    decisions: { 2: { decision: "include", reviewed: true, displayName: "Synthetic Example", level: "beginner",
      status: "active", birthDate: "", birthUnknownApproved: false, startsOn: "", unknownStartApproved: true,
      contactAction: "omit", contactName: "", contactPhone: "", identityConfirmed: false,
      duplicateConfirmed: false, ownerNote: "" } } };
}

test("missing level and status block the row with required reasons", () => {
  const review = fixture(); review.decisions[2].level = "unassigned"; review.decisions[2].status = "";
  const result = assessRow(review, review.originalRows[0]);
  assert.equal(result.state, "blocked");
  assert.deepEqual(Array.from(result.required, issue => issue.code), ["level", "status"]);
});

test("missing guardian and birth date may safely remain optional", () => {
  const review = fixture(); const result = assessRow(review, review.originalRows[0]);
  assert.equal(result.state, "ready"); assert.equal(result.required.length, 0);
  assert.ok(result.optional.some(issue => issue.code === "contactOptional"));
  assert.equal(readiness(review).expected.guardians, 0);
});

test("named guardian can be retained without a phone", () => {
  const review = fixture(); Object.assign(review.decisions[2], { contactAction: "keep", contactName: "Synthetic Guardian" });
  assert.equal(assessRow(review, review.originalRows[0]).state, "ready");
  assert.equal(readiness(review).expected.guardians, 1);
});

test("compound and unconfirmed local phones need confirmation", () => {
  const review = fixture(); Object.assign(review.decisions[2], { contactAction: "keep", contactName: "Synthetic Guardian", contactPhone: "20123456 / 22123456" });
  assert.equal(assessRow(review, review.originalRows[0]).state, "needsReview");
  review.decisions[2].contactPhone = "20123456";
  assert.equal(assessRow(review, review.originalRows[0]).state, "needsReview");
  review.phoneCountry = "TN";
  assert.equal(assessRow(review, review.originalRows[0]).state, "ready");
});

test("ambiguous birth date and unknown start require explicit decisions", () => {
  const review = fixture(); review.originalRows[0].issues = ["ambiguous_birth_date"];
  review.decisions[2].unknownStartApproved = false;
  const result = assessRow(review, review.originalRows[0]);
  assert.deepEqual(Array.from(result.confirmation, issue => issue.code), ["birthUnknown", "startUnknown"]);
  review.decisions[2].birthUnknownApproved = true; review.decisions[2].unknownStartApproved = true;
  assert.equal(assessRow(review, review.originalRows[0]).state, "ready");
});

test("duplicate comparison and owner review are confirmations", () => {
  const review = fixture(); review.originalRows[0].duplicateRows = [3]; review.decisions[2].reviewed = false;
  assert.equal(assessRow(review, review.originalRows[0]).state, "needsReview");
  review.decisions[2].duplicateConfirmed = true; review.decisions[2].reviewed = true;
  assert.equal(assessRow(review, review.originalRows[0]).state, "ready");
});

test("exact approved dash is evidence-only and incompatible date changes need review", () => {
  const review = fixture(); review.originalRows[0].cells.K.raw = "-";
  review.ownerApprovals.preStartPayment.cells = ["K2"]; review.decisions[2].startsOn = "2026-07-01";
  const report = readiness(review);
  assert.equal(report.ready, 1); assert.equal(report.expected.monthlyObservations, 5);
  assert.equal(report.sourcePaymentEvidence, 6); assert.equal(report.selectedStates.unpaid, 0);
  review.decisions[2].startsOn = "";
  assert.equal(assessRow(review, review.originalRows[0]).state, "needsReview");
});

test("excluded rows preserve source evidence and contribute no operational counts", () => {
  const review = fixture(); review.decisions[2].decision = "exclude";
  const report = readiness(review);
  assert.equal(report.excluded, 1); assert.equal(report.expected.swimmers, 0);
  assert.equal(report.sourcePaymentEvidence, 6); assert.equal(report.expected.monthlyObservations, 0);
});

test("resume rejects source tampering and preserves approved payment policy", () => {
  const original = fixture(), saved = structuredClone(original);
  saved.preStartPolicy = "hold"; delete saved.ownerApprovals;
  assert.equal(validateLoaded(saved, original).preStartPolicy, "exclude_pre_start");
  saved.originalRows[0].cells.H.raw = "99";
  assert.throws(() => validateLoaded(saved, original));
});

test("invalid, future and rolled-over dates cannot be ready", () => {
  for (const birthDate of ["2026-02-30", "2030-01-01", "invalid"]) {
    const review = fixture(); review.decisions[2].birthDate = birthDate;
    assert.equal(assessRow(review, review.originalRows[0]).state, "blocked");
  }
});
