"""What the Change seats screen says (spec 002). Runs the prototype's JavaScript."""
from jsbridge import js, js_req, js_sub, needs_node

pytestmark = needs_node

TODAY = "2026-06-16"        # 15 of 30 days left


def describe(sub, entered, today=TODAY):
    return js([("describeChange", [sub, entered, today])])[0]


# --- REQ-101, REQ-106, REQ-110: live outcome for an increase (worked example 1) ---
def test_req_101_req_106_increase_shows_charge_calculation_and_renewal_cost():
    view = describe(js_sub(), "13")
    assert view["state"] == "charge" and view["canConfirm"]
    assert view["headline"] == "Charge today: €15.00"
    assert view["calc"] == "3 added seats × €10.00 × 15 of 30 days left"
    assert view["renewal"] == "From 1 July: 13 seats, €130.00 per cycle"
    assert view["confirmLabel"] == "Confirm change"


def test_req_106_calculation_uses_singular_for_one_seat():
    assert describe(js_sub(), "11")["calc"].startswith("1 added seat × ")


# --- REQ-102: the effective date is always today ---------------------------------
def test_req_102_amount_follows_today_and_nothing_else():
    first_day = describe(js_sub(), "11", today="2026-06-01")
    last_day = describe(js_sub(), "11", today="2026-06-30")
    assert first_day["headline"] == "Charge today: €10.00"       # full cycle
    assert last_day["headline"] == "Charge today: €0.33"         # one day
    assert last_day["calc"].endswith("1 of 30 days left")


# --- REQ-106, REQ-110: a credit is a credit (worked example 2) --------------------
def test_req_106_req_110_decrease_with_credit_is_shown_without_a_minus_sign():
    view = describe(js_sub(policy="CREDIT"), "8")
    assert view["state"] == "credit" and view["amountMinor"] == -1000
    assert view["headline"] == "Credit today: €10.00"
    assert view["calc"] == "2 removed seats × €10.00 × 15 of 30 days left"
    assert view["renewal"] == "From 1 July: 8 seats, €80.00 per cycle"
    assert "-" not in view["headline"]


# --- REQ-107: no refund is explained before confirming (worked example 3) ---------
def test_req_107_end_of_term_decrease_explains_no_refund_and_renames_confirm():
    view = describe(js_sub(policy="END_OF_TERM"), "8")
    assert view["state"] == "scheduled" and view["canConfirm"]
    assert view["headline"] == "No refund for this cycle"
    assert "keep 10 seats until 1 July" in view["detail"]
    assert "then the subscription has 8 seats" in view["detail"]
    assert view["confirmLabel"] == "Schedule change"
    assert view["amountMinor"] == 0 and view["calc"] == ""


def test_req_107_increase_on_an_end_of_term_plan_is_still_charged():
    assert describe(js_sub(policy="END_OF_TERM"), "13")["headline"] == "Charge today: €15.00"


# --- REQ-103: limits are explained (worked example 4) -----------------------------
def test_req_103_below_minimum_names_the_minimum_and_blocks_confirm():
    view = describe(js_sub(min_seats=5, max_seats=20), "2")
    assert view["state"] == "blocked" and not view["canConfirm"]
    assert view["headline"] == "This plan needs at least 5 seats."


def test_req_103_above_maximum_names_the_maximum_and_blocks_confirm():
    view = describe(js_sub(min_seats=5, max_seats=20), "21")
    assert not view["canConfirm"]
    assert view["headline"] == "This plan allows up to 20 seats."


def test_req_103_exactly_at_a_limit_can_be_confirmed():
    sub = js_sub(min_seats=5, max_seats=20)
    assert describe(sub, "5")["canConfirm"] and describe(sub, "20")["canConfirm"]


# --- REQ-104: same count is not an error (worked example 5) -----------------------
def test_req_104_same_count_shows_nothing_and_cannot_be_confirmed():
    view = describe(js_sub(), "10")
    assert view["state"] == "idle" and not view["canConfirm"]
    assert view["headline"] == "" and view["detail"] == ""


# --- REQ-105: only whole numbers count ---------------------------------------------
def test_req_105_empty_text_fraction_and_negative_ask_for_a_whole_number():
    for entered in ["", "   ", "abc", "12.5", "-3", "1e3", "12 seats"]:
        view = describe(js_sub(), entered)
        assert view["state"] == "invalid" and not view["canConfirm"], entered
        assert view["headline"] == "Enter a whole number of seats."


def test_req_105_surrounding_spaces_are_ignored():
    assert describe(js_sub(), " 13 ")["headline"] == "Charge today: €15.00"


# --- REQ-108: subscription not active ------------------------------------------------
def test_req_108_suspended_subscription_says_why_and_blocks_confirm():
    view = describe(js_sub(status="SUSPENDED"), "13")
    assert view["state"] == "inactive" and not view["canConfirm"]
    assert view["headline"] == "This subscription is suspended."


def test_req_108_cancelled_subscription_says_why():
    view = describe(js_sub(status="CANCELLED"), "13")
    assert view["headline"] == "This subscription is cancelled." and not view["canConfirm"]


# --- REQ-109: confirmed once ---------------------------------------------------------
def test_req_109_same_request_sent_twice_changes_seats_and_charges_once():
    out = js([("serviceScript", [js_sub(), [js_req(13, request_id="A"),
                                            js_req(13, request_id="A")]])])[0]
    first, second = out["steps"]
    assert first["replayed"] is False and second["replayed"] is True
    assert second["result"] == first["result"] and first["result"]["amountMinor"] == 1500
    assert out["subscription"]["seats"] == 13          # not 16


def test_req_109_a_new_request_is_a_new_change():
    out = js([("serviceScript", [js_sub(), [js_req(13, request_id="A"),
                                            js_req(15, request_id="B")]])])[0]
    assert out["steps"][1]["result"]["amountMinor"] == 1000
    assert out["subscription"]["seats"] == 15


def test_req_109_scheduled_decrease_keeps_seats_until_renewal():
    out = js([("serviceScript", [js_sub(policy="END_OF_TERM"), [js_req(8)]])])[0]
    assert out["subscription"]["seats"] == 10 and out["subscription"]["scheduledSeats"] == 8


# --- REQ-110: money formatting ---------------------------------------------------------
def test_req_110_money_has_two_decimals_a_symbol_and_no_sign():
    calls = [("formatMoney", a) for a in
             [(1500, "EUR"), (-1000, "EUR"), (33, "EUR"), (5, "USD"), (0, "GBP"),
              (123456789, "EUR"), (1250, "CHF")]]
    assert js(calls) == ["€15.00", "€10.00", "€0.33", "$0.05", "£0.00",
                         "€1,234,567.89", "12.50 CHF"]
