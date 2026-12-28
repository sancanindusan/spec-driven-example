// Runs calls against docs/seatchange.js for the Python tests. Reads JSON on stdin:
// [{ "fn": "describeChange", "args": [...] }, ...] and prints the JSON results.
const api = require("../docs/seatchange.js");
let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  const calls = JSON.parse(input);
  const out = calls.map((c) => {
    if (c.fn === "serviceScript") {
      // args: [subscription, [request, request, ...]] -> results plus final subscription
      const svc = api.createService(c.args[0]);
      const steps = c.args[1].map((r) => svc.changeSeats(r));
      return { steps, subscription: svc.subscription() };
    }
    return api[c.fn].apply(null, c.args);
  });
  process.stdout.write(JSON.stringify(out));
});
