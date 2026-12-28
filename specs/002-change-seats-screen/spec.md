# [SPEC] Change seats screen (reseller prototype)

| Field | Value |
|---|---|
| Status | **APPROVED**<br>Requirements: Approved<br>High-Level Solution: Done<br>Low-Level Solution: Done |
| Authors | PO: requirements, screen states, acceptance criteria<br>Tech design: solution sections |
| Stakeholders | Resellers, Reseller support, Billing operations |
| References | [Spec 001: Mid-cycle seat changes](../001-seat-change-proration/spec.md) |

## Context

### Background and problem statement
Spec 001 defines what a seat change costs. It says nothing about what the reseller sees. Today a reseller asks support to change seats and learns the cost from the next invoice. Two questions reach support again and again: "what will this cost me?" and "why did I not get a refund?".

Resellers should change seats themselves and know the outcome before they confirm it.

This spec covers one screen, built as a clickable prototype so the behaviour can be tried and challenged before it is built into the product. The prototype runs in the browser with sample data and applies the rules of spec 001 unchanged.

### Product decisions
These four decisions were made by the product owner before the screen was designed. Each one is a requirement below.

| Question | Decision | Why |
|---|---|---|
| When does the reseller see the cost? | Live, while they change the number | The cost is the reason people hesitate. A second step hides it. |
| What happens with a seat count outside the plan limits? | Allow the entry, explain the limit | A control that silently stops at 5 does not tell anyone that the minimum is 5. |
| How is a decrease without refund handled? | Explained before confirming | A surprise after confirming becomes a support ticket. |
| From which date does a change apply? | Always today | Resellers do not backdate. Backdating stays with billing operations. |

## Requirements

### Functional requirements

| ID | Requirement |
|---|---|
| REQ-101 | For every seat count the reseller enters, the screen shows the outcome of that change before it is confirmed. The amount shown is the amount spec 001 would charge or credit (REQ-001, REQ-003), to the cent. |
| REQ-102 | A change is always effective today. The screen has no date field. |
| REQ-103 | The reseller can enter any whole number. If it is below the plan minimum or above the plan maximum, the screen names the limit in plain language and the change cannot be confirmed. |
| REQ-104 | If the entered count equals the current count, the screen shows no outcome and no error, and the change cannot be confirmed. |
| REQ-105 | If the entry is empty or is not a whole number of at least zero, the screen asks for a whole number of seats and the change cannot be confirmed. |
| REQ-106 | For an increase, or a decrease on a plan that credits removed seats, the screen shows three things: the amount charged or credited today, how it was calculated (seats changed, price per seat, days left in the cycle), and the cost per cycle from the next renewal. |
| REQ-107 | For a decrease on a plan that bills removed seats until renewal, the screen states before confirming that there is no refund for this cycle, that the current seats stay until the renewal date, and the count that starts on that date. The confirm action is named "Schedule change". |
| REQ-108 | If the subscription is not active, the seat control is unavailable and the screen says why. |
| REQ-109 | Confirming sends one request. Sending the same request again (double click, retry after a timeout) returns the first result and does not charge or credit a second time (spec 001, REQ-010). |
| REQ-110 | Amounts are shown in the subscription's currency with two decimals. A credit is shown as a credit, never as a negative charge. |

### Screen states

| Entered seat count | Plan | Outcome shown | Can confirm |
|---|---|---|---|
| Empty or not a whole number | any | "Enter a whole number of seats." | No |
| Same as current | any | Nothing | No |
| Below minimum | any | "This plan needs at least N seats." | No |
| Above maximum | any | "This plan allows up to N seats." | No |
| Higher, within limits | any | Charge today, calculation, cost from renewal | Yes, "Confirm change" |
| Lower, within limits | credits removed seats | Credit today, calculation, cost from renewal | Yes, "Confirm change" |
| Lower, within limits | bills until renewal | No refund, seats kept until renewal, count from renewal | Yes, "Schedule change" |
| any | subscription not active | Why seats cannot be changed | No |

### Worked examples
Plan: 10.00 EUR per seat per month. Cycle: 1 June to 1 July (30 days). Today: 16 June. Current seats: 10.

| # | Entered | Plan | Shown |
|---|---|---|---|
| 1 | 13 | any | Charge today: €15.00. 3 added seats × €10.00 × 15 of 30 days left. From 1 July: 13 seats, €130.00 per cycle. |
| 2 | 8 | credits removed seats | Credit today: €10.00. 2 removed seats × €10.00 × 15 of 30 days left. From 1 July: 8 seats, €80.00 per cycle. |
| 3 | 8 | bills until renewal | No refund for this cycle. You keep 10 seats until 1 July, then 8. |
| 4 | 2 | minimum 5 | This plan needs at least 5 seats. |
| 5 | 10 | any | Nothing. Confirm unavailable. |

### Acceptance criteria

**AC-1 Live cost for an increase (REQ-101, REQ-102, REQ-106, REQ-110)**
GIVEN an active subscription with 10 seats at 10.00 EUR, 15 of 30 days left today
WHEN the reseller enters 13
THEN the screen shows "Charge today: €15.00", the calculation, and "€130.00 per cycle" from the renewal date
AND nothing has been charged yet

**AC-2 Credit shown as a credit (REQ-106, REQ-110)**
GIVEN the plan credits removed seats
WHEN the reseller enters 8
THEN the screen shows "Credit today: €10.00"
AND no minus sign appears in the amount

**AC-3 No refund is explained first (REQ-107)**
GIVEN the plan bills removed seats until renewal on 1 July
WHEN the reseller enters 8
THEN the screen states there is no refund for this cycle, that 10 seats stay until 1 July, and that 8 seats start then
AND the confirm action reads "Schedule change"

**AC-4 Limits are explained, not enforced silently (REQ-103)**
GIVEN a plan with a minimum of 5 and a maximum of 20 seats
WHEN the reseller enters 2, or 21
THEN the screen shows "This plan needs at least 5 seats.", or "This plan allows up to 20 seats."
AND the change cannot be confirmed

**AC-5 Nothing to confirm (REQ-104, REQ-105)**
GIVEN a subscription with 10 seats
WHEN the reseller enters 10, or clears the field, or enters "abc"
THEN the change cannot be confirmed
AND only the invalid entries show a message

**AC-6 Subscription not active (REQ-108)**
GIVEN a suspended subscription
WHEN the screen opens
THEN the seat control is unavailable and the reason is shown

**AC-7 Confirmed once (REQ-109)**
GIVEN the reseller confirmed a change from 10 to 13
WHEN the same request is sent again
THEN the first result is returned
AND the subscription has 13 seats and one charge

### Non-functional requirements
- The prototype uses the rules of spec 001 and must give the same result as the Python implementation for every input. A test compares the two.
- The screen works with a keyboard and a screen reader: every control has a label, and outcome changes are announced.
- The screen is usable on a phone.
- No dependencies and no build step. One page, opened in a browser.

## Scope

### In scope
- One subscription, one screen: enter a seat count, see the outcome, confirm.
- The four product decisions above.
- Sample data and controls for trying the states (clearly marked as prototype controls).

### Out of scope
- Sign-in, lists of subscriptions, navigation.
- A real backend. The prototype keeps state in the browser tab.
- Tax, invoices, payment.
- Backdated changes (billing operations only).

## Assumptions
- Resellers think in "seats" and "renewal date", not in "proration" or "policy". If user testing shows otherwise, the wording in REQ-106 and REQ-107 changes.
- Showing the calculation builds trust and is not noise. If testing shows resellers ignore it, REQ-106 drops the calculation line.
- One currency per subscription. If a reseller is billed in a different currency than the plan, REQ-110 changes.
