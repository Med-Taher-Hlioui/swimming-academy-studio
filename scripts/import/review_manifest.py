"""Compile a local owner review into an approved-input candidate. Never connects to a database."""
import argparse
from dataclasses import asdict
from datetime import date
from difflib import SequenceMatcher
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from uuid import UUID

from shark_import import MONTHS, VERSION, preview, parse_phone
from xlsx_reader import Cell, read_source


class ReviewError(ValueError):
    pass


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def iso_day(value, label):
    if not value:
        return None
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ReviewError(label)
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError as error:
        raise ReviewError(label) from error


def compile_review(review, source):
    if review.get("format") != "shark-owner-review-v1":
        raise ReviewError("Unsupported review format")
    if sha256(source).hexdigest() != review.get("source", {}).get("sha256"):
        raise ReviewError("Original workbook hash differs from the reviewed snapshot")
    reference = iso_day(review.get("referenceDate"), "Reference date required")
    if not reference:
        raise ReviewError("Reference date required")
    country = review.get("phoneCountry")
    if country not in (None, "TN"):
        raise ReviewError("Phone country must be explicitly confirmed as TN or left unconfirmed")
    policy = review.get("preStartPolicy")
    if policy not in ("exclude_pre_start", "all_if_covered"):
        raise ReviewError("Owner approval of pre-start handling is required")
    if review.get("ownerApprovals", {}).get("preStartPayment", {}).get("approved") and policy != "exclude_pre_start":
        raise ReviewError("Selection conflicts with the recorded owner-approved pre-start exclusion")
    report, candidates = preview(source, phone_country=country, today=reference)
    originals = review.get("originalRows", [])
    if [r.get("row") for r in originals] != [c.row for c in candidates]:
        raise ReviewError("Original row coverage changed")
    decisions = review.get("decisions", {})
    selected = []
    errors = []
    source_ids = set()
    for original, candidate in zip(originals, candidates):
        if original.get("cells") != {k: asdict(v) for k, v in candidate.cells.items()}:
            raise ReviewError("Original source cells changed")
        decision = decisions.get(str(candidate.row), {})
        label = "Excel row " + str(candidate.row)
        # Unreviewed and held rows are deferred without changing their owner decisions.
        if decision.get("decision") != "include" or decision.get("reviewed") is not True:
            continue
        try:
            if candidate.reasons & {"invalid_plan", "invalid_payment_marker", "invalid_document_marker", "invalid_start_date"}:
                raise ReviewError("unsupported source marker or date needs a separately reviewed mapping correction")
            level = decision.get("level")
            if level not in ("beginner", "developing", "advanced"):
                raise ReviewError("reviewed swimming level required; unassigned remains on hold")
            name = decision.get("displayName", "").strip()
            if not name or len(name) > 160 or any(ord(ch) < 32 for ch in name):
                raise ReviewError("valid reviewed swimmer name required")
            if "missing_swimmer_identity" in candidate.reasons and not decision.get("identityConfirmed"):
                raise ReviewError("incomplete identity needs explicit confirmation")
            close_identity = any(
                other.row != candidate.row and candidate.identity and other.identity
                and candidate.identity[1] == other.identity[1]
                and SequenceMatcher(None, candidate.identity[0], other.identity[0]).ratio() >= 0.75
                for other in candidates
            )
            if (close_identity or original.get("duplicateRows")) and not decision.get("duplicateConfirmed"):
                raise ReviewError("possible duplicate needs explicit identity confirmation")
            status = decision.get("status")
            if status not in ("active", "trial"):
                raise ReviewError("swimmer enrollment status required")
            birth = iso_day(decision.get("birthDate"), "valid reviewed birth date required")
            if birth and birth > reference:
                raise ReviewError("birth date cannot be in the future")
            if "ambiguous_birth_date" in candidate.reasons and not birth and not decision.get("birthUnknownApproved"):
                raise ReviewError("ambiguous birth date requires a correction or explicit unknown decision")
            start = iso_day(decision.get("startsOn"), "valid reviewed start date required")
            if not start and decision.get("unknownStartApproved") is not True:
                raise ReviewError("unknown subscription start requires explicit approval")
            contact = None
            action = decision.get("contactAction")
            if action not in ("keep", "omit"):
                raise ReviewError("guardian contact decision required")
            if action == "keep":
                parent = decision.get("contactName", "").strip()
                if not parent or len(parent) > 160 or any(ord(ch) < 32 for ch in parent):
                    raise ReviewError("reviewed guardian name required")
                phone = decision.get("contactPhone", "").strip()
                try:
                    normalized_phone = parse_phone(Cell("text", phone), country) if phone else None
                except ValueError as error:
                    raise ReviewError("one confirmed guardian phone required; compound cells need a primary choice") from error
                contact = {"source_id": str(UUID(original["contactSourceId"])), "display_name": parent,
                           "phone": normalized_phone, "email": None}
            identities = [str(UUID(original["sourceId"])), str(UUID(original["subscriptionSourceId"]))]
            if contact:
                identities.append(contact["source_id"])
            if len(set(identities)) != len(identities) or any(i in source_ids for i in identities):
                raise ReviewError("persistent source entity identifiers must be unique")
            source_ids.update(identities)
            selected.append({"excel_row": candidate.row, "reviewed": True, "start_reviewed": True,
                             "source_id": identities[0], "subscription_source_id": identities[1],
                             "fingerprint": candidate.fingerprint, "display_name": name, "level": level,
                             "status": status, "birth_date": birth, "contact": contact,
                             "price_tnd": candidate.price_tnd, "starts_on": start, "ends_before": None,
                             "documents": {kind: raw for kind, (raw, _) in candidate.documents.items()}})
        except (ReviewError, ValueError, KeyError) as error:
            # Fixed validation messages omit source values and personal identifiers.
            message = str(error) if isinstance(error, ReviewError) else "invalid persistent source identifier"
            errors.append(label + ": " + message)
    if errors:
        raise ReviewError("\n".join(errors))
    if not selected:
        raise ReviewError("No rows approved for import")
    selected_by_row = {row["excel_row"]: row for row in selected}
    payments = []
    approved_cells = set(review.get("ownerApprovals", {}).get("preStartPayment", {}).get("cells", []))
    month_columns = {month: column for column, month in MONTHS.items()}
    for candidate in candidates:
        row = selected_by_row.get(candidate.row)
        for (_, month), (raw, status) in candidate.monthly.items():
            include = row is not None
            if row and row["starts_on"]:
                next_month = date(2026, month + 1, 1).isoformat()
                if row["starts_on"] >= next_month:
                    if policy != "exclude_pre_start" or status != "unknown":
                        raise ReviewError("Excel row " + str(candidate.row) + " has unapproved out-of-term observations")
                    include = False
            cell = month_columns[month] + str(candidate.row)
            if row and approved_cells and ((cell in approved_cells and include) or (cell not in approved_cells and not include)):
                raise ReviewError("Excel row " + str(candidate.row) + " start date conflicts with the exact approved dash exclusions")
            payments.append({"excel_row": candidate.row, "month": month, "raw": raw, "selected": include})
    manifest = {"format_version": 1, "owner_reviewed": True, "source_digest": report["sourceDigest"],
                "preview_digest": report["previewDigest"], "mapping_version": VERSION, "billing_year": 2026,
                "phone_country": country, "pre_start_policy": policy,
                "source_rows": [c.row for c in candidates], "rows": selected, "payments": payments}
    manifest["source_preview_digest"] = report["previewDigest"]
    manifest["preview_digest"] = sha256(canonical({"source_preview": report["previewDigest"],
        "rows": selected, "payments": payments, "policy": policy}).encode("utf-8")).hexdigest()
    # Monthly and document coverage must remain complete even if a row is excluded from apply.
    if len(payments) != 6 * len(candidates):
        raise ReviewError("Original marker coverage is incomplete")
    counts = {"swimmers": len(selected), "contacts": sum(r["contact"] is not None for r in selected),
              "plans": len({r["price_tnd"] for r in selected}), "subscriptions": len(selected),
              "documents": 2 * len(selected), "payment_evidence": len(payments),
              "monthly_observations": sum(p["selected"] for p in payments)}
    return manifest, counts


def main():
    parser = argparse.ArgumentParser(description="Local-only owner-review compiler")
    parser.add_argument("--review", type=Path, required=True)
    parser.add_argument("--workbook", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    private_root = (Path(__file__).resolve().parents[2] / ".local-dev").resolve()
    if private_root not in args.out.resolve().parents:
        parser.error("Private manifest output must be inside the ignored .local-dev directory")
    try:
        review = json.loads(args.review.read_text(encoding="utf-8-sig"))
        manifest, counts = compile_review(review, read_source(args.workbook))
        encoded = canonical(manifest).encode("utf-8")
        args.out.write_bytes(encoded)
        print(json.dumps({"mode": "local-compiled-candidate", "manifest_sha256": sha256(encoded).hexdigest(), "counts": counts}))
    except (ReviewError, ValueError, OSError) as error:
        print(str(error) if isinstance(error, ReviewError) else "Review input could not be validated", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
