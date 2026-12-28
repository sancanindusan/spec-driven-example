"""Every requirement in every spec has a test."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_every_requirement_is_referenced_by_a_test():
    specs = sorted((ROOT / "specs").glob("*/spec.md"))
    assert len(specs) >= 2, "expected one spec per feature folder"
    tests = " ".join(p.read_text() for p in (ROOT / "tests").glob("test_*.py")
                     if p.name != "test_traceability.py")
    covered = {f"REQ-{n}" for n in re.findall(r"req[_-](\d{3})", tests, flags=re.I)}
    for spec in specs:
        required = set(re.findall(r"REQ-\d{3}", spec.read_text()))
        assert required, f"no requirements found in {spec}"
        missing = sorted(required - covered)
        assert missing == [], f"{spec.parent.name}: untested {missing}"
