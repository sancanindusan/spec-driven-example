"""Calls the prototype's JavaScript (docs/seatchange.js) from the Python tests."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which("node")

needs_node = pytest.mark.skipif(NODE is None, reason="node is not installed")


def js(calls):
    """calls: list of (function name, args). Returns the list of results."""
    payload = json.dumps([{"fn": fn, "args": list(args)} for fn, args in calls])
    done = subprocess.run([NODE, str(ROOT / "tests" / "js_runner.js")], input=payload,
                          capture_output=True, text=True, check=True)
    return json.loads(done.stdout)


def js_sub(seats=10, status="ACTIVE", policy="CREDIT", min_seats=1, max_seats=None,
           price=1000, currency="EUR", scheduled=None):
    """The same subscription as helpers.make_sub, in the prototype's shape."""
    return {"id": "sub-1", "seats": seats, "status": status,
            "cycleStart": "2026-06-01", "cycleEnd": "2026-07-01", "scheduledSeats": scheduled,
            "plan": {"unitPriceMinor": price, "currency": currency, "minSeats": min_seats,
                     "maxSeats": max_seats, "decreasePolicy": policy}}


def js_req(seats, day=16, request_id="req-1"):
    return {"requestId": request_id, "subscriptionId": "sub-1", "requestedSeats": seats,
            "effectiveDate": f"2026-06-{day:02d}"}
