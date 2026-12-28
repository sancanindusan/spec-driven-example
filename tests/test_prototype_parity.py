"""The prototype's JavaScript gives the same result as the Python rules (spec 002, REQ-101)."""
import itertools
from datetime import date

from helpers import make_sub
from jsbridge import js, js_req, js_sub, needs_node
from seatchange import (DecreasePolicy, SeatChangeRequest, Status,
                        evaluate_seat_change)

pytestmark = needs_node


def as_js_shape(result):
    return {"accepted": result.accepted,
            "reason": result.reason.value if result.reason else None,
            "amountMinor": result.amount_minor, "currency": result.currency,
            "seatsNow": result.seats_now, "seatsNextCycle": result.seats_next_cycle}


def test_req_101_javascript_matches_python_for_every_combination():
    statuses = ["ACTIVE", "SUSPENDED", "CANCELLED"]
    policies = ["CREDIT", "END_OF_TERM"]
    limits = [(1, None), (5, 20)]
    prices = [1000, 650, 420, 999, 1]          # includes prices that force rounding
    seats_from = [1, 10, 20]
    seats_to = [0, 1, 2, 5, 9, 10, 11, 13, 20, 21, 250]
    days = [-1, 1, 2, 15, 16, 21, 30, 31]      # 31 May and 1 July are outside the cycle

    cases, expected = [], []
    for status, policy, (lo, hi), price, cur, new, day in itertools.product(
            statuses, policies, limits, prices, seats_from, seats_to, days):
        effective = date(2026, 5, 31) if day == -1 else (
            date(2026, 7, 1) if day == 31 else date(2026, 6, day))
        py_sub = make_sub(seats=cur, status=Status(status), policy=DecreasePolicy(policy),
                          min_seats=lo, max_seats=hi, price=price)
        py_req = SeatChangeRequest("req-1", "sub-1", new, effective)
        expected.append(as_js_shape(evaluate_seat_change(py_sub, py_req)))
        request = js_req(new)
        request["effectiveDate"] = effective.isoformat()
        cases.append(("evaluateSeatChange",
                      [js_sub(seats=cur, status=status, policy=policy, min_seats=lo,
                              max_seats=hi, price=price), request]))

    actual = js(cases)
    assert len(actual) == len(expected) > 5000
    mismatches = [(c[1], e, a) for c, e, a in zip(cases, expected, actual) if e != a]
    assert mismatches == [], f"{len(mismatches)} differ, first: {mismatches[0]}"


def test_req_101_rounding_matches_python_on_halves():
    # Spec 001, REQ-002 through the prototype: halves go away from zero, both signs.
    pairs = [(10, 4), (-10, 4), (9, 4), (11, 4), (0, 7), (-1, 2), (1, 2)]
    assert js([("roundHalfAwayFromZero", p) for p in pairs]) == [3, -3, 2, 3, 0, -1, 1]
