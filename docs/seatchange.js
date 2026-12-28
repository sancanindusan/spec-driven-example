/*
 * Seat-change rules for the prototype.
 * Specs: specs/001-seat-change-proration/spec.md (rules)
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

  return {
    roundHalfAwayFromZero: roundHalfAwayFromZero,
    evaluateSeatChange: evaluateSeatChange,
    formatDate: formatDate,
    daysBetween: daysBetween
  };
});
