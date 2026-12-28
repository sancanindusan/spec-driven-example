/*
 * Seat-change rules and screen logic for the prototype.
 * Specs: specs/001-seat-change-proration/spec.md (rules)
 *        specs/002-change-seats-screen/spec.md  (what the screen says)
 *
 * Pure functions only: no DOM, no clock, no I/O. Money is integer minor units.
 * Dates are "YYYY-MM-DD" strings; day arithmetic is done in UTC.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SeatChange = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var MS_PER_DAY = 86400000;
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
                "August", "September", "October", "November", "December"];
  var SYMBOLS = { EUR: "€", USD: "$", GBP: "£" };

  function dayNumber(iso) {
    var p = iso.split("-");
    return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / MS_PER_DAY);
  }

  function daysBetween(fromIso, toIso) {
    return dayNumber(toIso) - dayNumber(fromIso);
  }

  function formatDate(iso) {
    var p = iso.split("-");
    return +p[2] + " " + MONTHS[+p[1] - 1];
  }

  /* Spec 001, REQ-002: nearest minor unit, halves away from zero. Integers only. */
  function roundHalfAwayFromZero(numerator, denominator) {
    if (!(denominator > 0)) throw new Error("denominator must be positive");
    var sign = numerator < 0 ? -1 : 1;
    var q = Math.floor((2 * Math.abs(numerator) + denominator) / (2 * denominator));
    return q === 0 ? 0 : sign * q;
  }

  function reject(sub, reason) {
    /* Spec 001, REQ-011: nothing changes, amount is zero. */
    return { accepted: false, reason: reason, amountMinor: 0, currency: sub.plan.currency,
             seatsNow: sub.seats, seatsNextCycle: sub.scheduledSeats == null ? null : sub.scheduledSeats };
  }

  /* Spec 001: checks in the order fixed by the decision table; first failure wins. */
  function validate(sub, req) {
    var plan = sub.plan;
    if (sub.status !== "ACTIVE") return "SUBSCRIPTION_NOT_ACTIVE";
    var d = dayNumber(req.effectiveDate);
    if (!(dayNumber(sub.cycleStart) <= d && d < dayNumber(sub.cycleEnd))) return "OUTSIDE_BILLING_CYCLE";
    if (req.requestedSeats === sub.seats) return "NO_CHANGE";
    if (req.requestedSeats < plan.minSeats) return "BELOW_MINIMUM_SEATS";
    if (plan.maxSeats != null && req.requestedSeats > plan.maxSeats) return "ABOVE_MAXIMUM_SEATS";
    return null;
  }

  function evaluateSeatChange(sub, req) {
    var reason = validate(sub, req);
    if (reason) return reject(sub, reason);

    var plan = sub.plan;
    var delta = req.requestedSeats - sub.seats;

    /* Spec 001, REQ-004: decrease takes effect at renewal, no money moves. */
    if (delta < 0 && plan.decreasePolicy === "END_OF_TERM") {
      return { accepted: true, reason: null, amountMinor: 0, currency: plan.currency,
               seatsNow: sub.seats, seatsNextCycle: req.requestedSeats };
    }

    /* Spec 001, REQ-001 / REQ-003: prorate on remaining days, round once on the total. */
    var remaining = daysBetween(req.effectiveDate, sub.cycleEnd);
    var total = daysBetween(sub.cycleStart, sub.cycleEnd);
    var amount = roundHalfAwayFromZero(plan.unitPriceMinor * delta * remaining, total);
    return { accepted: true, reason: null, amountMinor: amount, currency: plan.currency,
             seatsNow: req.requestedSeats,
             seatsNextCycle: sub.scheduledSeats == null ? null : sub.scheduledSeats };
  }

  /* REQ-110: two decimals from integer minor units; the sign is never part of the text. */
  function formatMoney(amountMinor, currency) {
    var abs = Math.abs(amountMinor);
    var whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var cents = String(abs % 100);
    if (cents.length < 2) cents = "0" + cents;
    var symbol = SYMBOLS[currency];
    return symbol ? symbol + whole + "." + cents : whole + "." + cents + " " + currency;
  }

  function plural(n, word) {
    return n + " " + word + (n === 1 ? "" : "s");
  }

  /* REQ-105: only a whole number of at least zero counts as an entry. */
  function parseSeats(text) {
    var t = String(text == null ? "" : text).trim();
    if (!/^\d{1,7}$/.test(t)) return null;
    return parseInt(t, 10);
  }

  function emptyView(state, requestedSeats) {
    return { state: state, canConfirm: false, confirmLabel: "Confirm change", headline: "",
             detail: "", calc: "", renewal: "", amountMinor: 0, requestedSeats: requestedSeats };
  }

  /*
   * Spec 002: what the screen says for one entry. `today` is always the
   * effective date (REQ-102); there is no other way to pass a date in.
   */
  function describeChange(sub, enteredText, today) {
    var plan = sub.plan;

    /* REQ-108 */
    if (sub.status !== "ACTIVE") {
      var v0 = emptyView("inactive", null);
      v0.headline = sub.status === "CANCELLED"
        ? "This subscription is cancelled."
        : "This subscription is suspended.";
      v0.detail = sub.status === "CANCELLED"
        ? "Seats can't be changed on a cancelled subscription."
        : "Seats can be changed once it is active again.";
      return v0;
    }

    /* REQ-105 */
    var seats = parseSeats(enteredText);
    if (seats === null) {
      var v1 = emptyView("invalid", null);
      v1.headline = "Enter a whole number of seats.";
      return v1;
    }

    var result = evaluateSeatChange(sub, {
      requestId: "preview", subscriptionId: sub.id, requestedSeats: seats, effectiveDate: today
    });

    if (!result.accepted) {
      /* REQ-104: same count is not an error. */
      if (result.reason === "NO_CHANGE") return emptyView("idle", seats);
      var v2 = emptyView("blocked", seats);
      /* REQ-103 */
      if (result.reason === "BELOW_MINIMUM_SEATS") {
        v2.headline = "This plan needs at least " + plural(plan.minSeats, "seat") + ".";
      } else if (result.reason === "ABOVE_MAXIMUM_SEATS") {
        v2.headline = "This plan allows up to " + plural(plan.maxSeats, "seat") + ".";
      } else {
        v2.headline = "This billing cycle has ended.";
        v2.detail = "Reload the page to see the current cycle.";
      }
      return v2;
    }

    var renewalDate = formatDate(sub.cycleEnd);
    var delta = seats - sub.seats;
    var view = emptyView("charge", seats);
    view.canConfirm = true;
    view.renewal = "From " + renewalDate + ": " + plural(seats, "seat") + ", " +
      formatMoney(plan.unitPriceMinor * seats, plan.currency) + " per cycle";

    /* REQ-107 */
    if (delta < 0 && plan.decreasePolicy === "END_OF_TERM") {
      view.state = "scheduled";
      view.confirmLabel = "Schedule change";
      view.headline = "No refund for this cycle";
      view.detail = "This plan bills removed seats until renewal. You keep " +
        plural(sub.seats, "seat") + " until " + renewalDate + ", then the subscription has " +
        plural(seats, "seat") + ".";
      return view;
    }

    /* REQ-101, REQ-106 */
    var remaining = daysBetween(today, sub.cycleEnd);
    var total = daysBetween(sub.cycleStart, sub.cycleEnd);
    var n = Math.abs(delta);
    view.state = delta > 0 ? "charge" : "credit";
    view.amountMinor = result.amountMinor;
    view.headline = (delta > 0 ? "Charge today: " : "Credit today: ") +
      formatMoney(result.amountMinor, plan.currency);
    view.calc = n + (delta > 0 ? " added " : " removed ") + (n === 1 ? "seat" : "seats") + " × " +
      formatMoney(plan.unitPriceMinor, plan.currency) + " × " + remaining + " of " + total + " days left";
    return view;
  }

  /* REQ-109: applies a result once per request ID (spec 001, REQ-010). */
  function createService(initial) {
    var sub = initial;
    var processed = {};
    return {
      subscription: function () { return sub; },
      changeSeats: function (req) {
        if (Object.prototype.hasOwnProperty.call(processed, req.requestId)) {
          return { result: processed[req.requestId], replayed: true };
        }
        var result = evaluateSeatChange(sub, req);
        processed[req.requestId] = result;
        if (result.accepted) {
          sub = Object.assign({}, sub, { seats: result.seatsNow, scheduledSeats: result.seatsNextCycle });
        }
        return { result: result, replayed: false };
      }
    };
  }

  return {
    roundHalfAwayFromZero: roundHalfAwayFromZero,
    evaluateSeatChange: evaluateSeatChange,
    describeChange: describeChange,
    formatMoney: formatMoney,
    formatDate: formatDate,
    daysBetween: daysBetween,
    parseSeats: parseSeats,
    createService: createService
  };
});
