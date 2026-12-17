"""Synthetic owner-review validation. No personal records or database connection."""
from copy import deepcopy
from dataclasses import asdict
from hashlib import sha256
import unittest
from uuid import uuid4
from io import BytesIO
from zipfile import ZipFile

from build_owner_review import render
from review_manifest import ReviewError, compile_review
from shark_import import preview
from test_shark_import import fixture


def review_fixture():
    source = fixture()
    cleaned = BytesIO()
    with ZipFile(BytesIO(source)) as original, ZipFile(cleaned, "w") as output:
        for info in original.infolist():
            data = original.read(info.filename)
            if info.filename.endswith("sheet1.xml"):
                data = data.replace(b">oops<", b">P<").replace(b">missing<", b">X<")
            output.writestr(info, data)
    source = cleaned.getvalue()
    _, candidates = preview(source, "TN", "2026-11-14")
    review = {"format": "shark-owner-review-v1", "referenceDate": "2026-11-14",
              "source": {"sha256": sha256(source).hexdigest()}, "phoneCountry": "TN",
              "preStartPolicy": "exclude_pre_start", "originalRows": [], "decisions": {}}
    for candidate in candidates:
        review["originalRows"].append({"row": candidate.row,
            "cells": {key: asdict(value) for key, value in candidate.cells.items()},
            "sourceId": str(uuid4()), "subscriptionSourceId": str(uuid4()),
            "contactSourceId": str(uuid4()), "issues": sorted(candidate.reasons), "duplicateRows": []})
        review["decisions"][str(candidate.row)] = {
            "decision": "include" if candidate.row == 2 else "exclude", "reviewed": True,
            "displayName": "Synthetic Example", "level": "beginner", "status": "active",
            "birthDate": "2014-12-27", "startsOn": "2026-06-01", "contactAction": "keep",
            "contactName": "Synthetic Guardian", "contactPhone": "20123456", "duplicateConfirmed": True,
            "identityConfirmed": False, "birthUnknownApproved": False, "unknownStartApproved": False, "ownerNote": ""}
    return source, review


class ReviewTests(unittest.TestCase):
    def test_compiles_selected_row_and_preserves_all_source_cells(self):
        source, review = review_fixture()
        manifest, counts = compile_review(review, source)
        self.assertEqual(counts, {"swimmers": 1, "contacts": 1, "plans": 1, "subscriptions": 1,
            "documents": 2, "payment_evidence": 18, "monthly_observations": 6})
        self.assertEqual(manifest["payments"][0]["raw"], " p ")
        self.assertIsNone(manifest["payments"][4]["raw"])
        self.assertEqual(manifest["rows"][0]["contact"]["phone"], "+21620123456")

    def test_source_bytes_and_original_cells_cannot_change(self):
        source, review = review_fixture()
        with self.assertRaisesRegex(ReviewError, "hash differs"):
            compile_review(review, source + b"changed")
        review["originalRows"][0]["cells"]["B"]["raw"] = "Changed"
        with self.assertRaisesRegex(ReviewError, "source cells changed"):
            compile_review(review, source)

    def test_unassigned_and_unreviewed_rows_remain_on_hold(self):
        source, review = review_fixture()
        review["decisions"]["2"]["level"] = "unassigned"
        with self.assertRaisesRegex(ReviewError, "unassigned remains on hold"):
            compile_review(review, source)
        review["decisions"]["2"]["decision"] = "hold"
        with self.assertRaisesRegex(ReviewError, "No rows approved"):
            compile_review(review, source)

    def test_deferred_rows_remain_unapproved_and_batch_previews_track_selection(self):
        source, review = review_fixture()
        review["decisions"]["3"].update(decision="hold", reviewed=False)
        before = deepcopy(review)
        manifest, counts = compile_review(review, source)
        self.assertEqual(review, before)
        self.assertEqual([r["excel_row"] for r in manifest["rows"]], [2])
        self.assertEqual(counts["payment_evidence"], 18)
        review["decisions"]["3"].update(decision="include", reviewed=True, birthDate="", birthUnknownApproved=True)
        expanded, _ = compile_review(review, source)
        self.assertNotEqual(manifest["preview_digest"], expanded["preview_digest"])
        self.assertEqual(manifest["rows"][0]["source_id"], expanded["rows"][0]["source_id"])

    def test_guardian_may_be_omitted_or_retained_without_phone(self):
        source, review = review_fixture()
        review["decisions"]["2"]["contactAction"] = "omit"
        self.assertIsNone(compile_review(review, source)[0]["rows"][0]["contact"])
        review["decisions"]["2"]["contactAction"] = "keep"
        review["decisions"]["2"]["contactPhone"] = ""
        self.assertIsNone(compile_review(review, source)[0]["rows"][0]["contact"]["phone"])

    def test_exact_approved_exclusions_cannot_be_silently_reincluded(self):
        source, review = review_fixture()
        review["ownerApprovals"] = {"preStartPayment": {"approved": True, "cells": ["L2"]}}
        with self.assertRaisesRegex(ReviewError, "exact approved dash exclusions"):
            compile_review(review, source)

    def test_unknown_start_requires_explicit_decision(self):
        source, review = review_fixture()
        review["decisions"]["2"]["startsOn"] = ""
        with self.assertRaisesRegex(ReviewError, "unknown subscription start"):
            compile_review(review, source)
        review["decisions"]["2"]["unknownStartApproved"] = True
        self.assertIsNone(compile_review(review, source)[0]["rows"][0]["starts_on"])

    def test_compound_phone_and_country_are_not_guessed(self):
        source, review = review_fixture()
        review["phoneCountry"] = None
        with self.assertRaises(ReviewError):
            compile_review(review, source)
        review["phoneCountry"] = "TN"
        review["decisions"]["2"]["contactPhone"] = "20123456 / 22123456"
        with self.assertRaisesRegex(ReviewError, "primary choice"):
            compile_review(review, source)

    def test_pre_start_policy_and_raw_dash_evidence(self):
        source, review = review_fixture()
        review["preStartPolicy"] = "hold"
        with self.assertRaisesRegex(ReviewError, "Owner approval"):
            compile_review(review, source)
        review["preStartPolicy"] = "exclude_pre_start"
        # June contains a paid token, so moving the start to July cannot hide it.
        review["decisions"]["2"]["startsOn"] = "2026-07-01"
        with self.assertRaisesRegex(ReviewError, "out-of-term"):
            compile_review(review, source)

    def test_recorded_payment_approval_cannot_silently_change_policy(self):
        source, review = review_fixture()
        review["ownerApprovals"] = {"preStartPayment": {"approved": True}}
        review["preStartPolicy"] = "all_if_covered"
        with self.assertRaisesRegex(ReviewError, "recorded owner-approved"):
            compile_review(review, source)

    def test_approved_pre_start_dash_is_evidence_only(self):
        source, review = review_fixture()
        changed = BytesIO()
        with ZipFile(BytesIO(source)) as original, ZipFile(changed, "w") as output:
            for info in original.infolist():
                output.writestr(info, original.read(info.filename).replace(b"> p <", b">-<"))
        source = changed.getvalue()
        review["source"]["sha256"] = sha256(source).hexdigest()
        _, candidates = preview(source, "TN", "2026-11-14")
        review["originalRows"][0]["cells"] = {k: asdict(v) for k, v in candidates[0].cells.items()}
        review["decisions"]["2"]["startsOn"] = "2026-07-01"
        manifest, counts = compile_review(review, source)
        june = next(p for p in manifest["payments"] if p["excel_row"] == 2 and p["month"] == 6)
        self.assertEqual(june["raw"], "-")
        self.assertIs(june["selected"], False)
        self.assertEqual(counts["monthly_observations"], 5)
        self.assertEqual(counts["payment_evidence"], 18)

    def test_invalid_original_markers_require_mapping_review(self):
        source, review = review_fixture()
        source = fixture()
        review["source"]["sha256"] = sha256(source).hexdigest()
        _, candidates = preview(source, "TN", "2026-11-14")
        review["originalRows"][2]["cells"] = {k: asdict(v) for k, v in candidates[2].cells.items()}
        review["decisions"]["4"] = deepcopy(review["decisions"]["2"])
        with self.assertRaisesRegex(ReviewError, "mapping correction"):
            compile_review(review, source)

    def test_matrix_duplicate_flags_require_explicit_confirmation(self):
        source, review = review_fixture()
        review["originalRows"][0]["duplicateRows"] = [3]
        review["decisions"]["2"]["duplicateConfirmed"] = False
        with self.assertRaisesRegex(ReviewError, "duplicate needs explicit"):
            compile_review(review, source)

    def test_offline_review_blocks_network_and_escapes_embedded_source(self):
        _, review = review_fixture()
        review["decisions"]["2"]["displayName"] = "</script><script>alert(1)</script>"
        html = render(review)
        self.assertIn("connect-src 'none'", html)
        self.assertIn("form-action 'none'", html)
        self.assertNotIn("</script><script>alert(1)</script>", html)
        self.assertIn("\\u003c/script>", html)
        self.assertNotIn("__REVIEW_DATA__", html)


if __name__ == "__main__":
    unittest.main()
