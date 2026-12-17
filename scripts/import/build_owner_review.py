"""Generate an offline private review interface. No server, telemetry or database access."""
import argparse
import json
from pathlib import Path


def render(review):
    template = Path(__file__).with_name("owner_review.html").read_text(encoding="utf-8")
    script = Path(__file__).with_name("owner_review.js").read_text(encoding="utf-8")
    return template.replace("__REVIEW_SCRIPT__", script).replace("__REVIEW_DATA__", json.dumps(review, ensure_ascii=False).replace("<", "\\u003c"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--review", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    root = (Path(__file__).resolve().parents[2] / ".local-dev").resolve()
    if root not in args.out.resolve().parents:
        parser.error("Private output must remain inside .local-dev")
    args.out.write_text(render(json.loads(args.review.read_text(encoding="utf-8-sig"))), encoding="utf-8")
    print("Offline review interface generated in the ignored private directory")
