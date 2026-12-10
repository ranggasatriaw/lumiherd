import { test } from "node:test";
import assert from "node:assert/strict";
import { usable, forecast, shares, dayOf, week } from "../lumiherd/mods/lumiherd-usages/forecast.js";

const H = 3_600_000;
const at = (day, hour) => new Date(2026, 11, day, hour, 0, 0).getTime();

test("usable: only the hours from 8 to midnight count", () => {
  assert.equal(usable(at(7, 8), at(7, 12)), 4 * H);
  assert.equal(usable(at(7, 2), at(7, 9)), 1 * H);
  assert.equal(usable(at(7, 22), at(8, 10)), 4 * H);
  assert.equal(usable(at(7, 0), at(9, 0)), 32 * H);
  assert.equal(usable(at(7, 12), at(7, 12)), 0);
});

// A week from Dec 7, 08:00: 7 days of 16 usable hours.
const week_ = (used) => ({ used, resetsAt: at(14, 8) });

const week50 = () => week_(50);
test("forecast: on an even pace it heads for 100%", () => {
  const f = forecast(week_(50), at(10, 16));
  assert.equal(Math.round(f.even), 50);
  assert.equal(Math.round(f.heading), 100);
});

test("forecast: slower than even is ok, faster runs out before the reset", () => {
  const slow = forecast(week_(20), at(10, 16));
  assert.equal(slow.verdict, "ok");
  assert.equal(Math.round(slow.heading), 40);
  assert.equal(slow.runsOut, null);
  const fast = forecast(week_(75), at(10, 16));
  assert.equal(fast.verdict, "over");
  assert.equal(Math.round(fast.heading), 150);
  // 75% in 56 usable hours: the last 25% take 18.67 more, Dec 11 in the evening.
  assert.equal(new Date(fast.runsOut).getDate(), 11);
  assert.equal(new Date(fast.runsOut).getHours(), 18);
  assert.equal(forecast(week_(45), at(10, 16)).verdict, "tight");
});

test("forecast: the week's first hours count as a whole usable day", () => {
  assert.equal(Math.round(forecast(week_(10), at(7, 10)).heading), 70);
});

test("forecast: used up, or no reading", () => {
  assert.equal(forecast(week_(100), at(10, 16)).verdict, "out");
  assert.equal(forecast(null, at(10, 16)), null);
  assert.equal(forecast({ used: 40, resetsAt: at(9, 8) }, at(10, 16)), null);
});

test("shares: each project's part of the window's spend, the small ones together", () => {
  const days = [
    { day: "2026-12-06", rows: [["old", "m", 100, 0, 0, 0, 0]] },
    { day: "2026-12-07", rows: [["a", "m", 6, 0, 0, 0, 0], ["b", "m", 2, 0, 0, 0, 0]] },
    { day: "2026-12-08", rows: [["a", "n", 1, 0, 0, 0, 0], ["c", "m", 0.5, 0, 0, 0, 0], ["d", "m", 0.5, 0, 0, 0, 0]] },
  ];
  assert.deepEqual(shares(days, "2026-12-07", 2), [{ name: "a", share: 0.7 }, { name: "b", share: 0.2 }, { name: null, share: 0.1 }]);
  assert.deepEqual(shares(days, "2026-12-09", 2), []);
});

test("dayOf: a time's local day, as the report names days", () => {
  assert.equal(dayOf(at(7, 8)), "2026-12-07");
});

test("week: a column a day, what was used, where it's heading, and the even pace", () => {
  const days = [
    { day: "2026-12-06", rows: [["old", "m", 9, 0, 0, 0, 0]] },
    { day: "2026-12-07", rows: [["a", "m", 1, 0, 0, 0, 0]] },
    { day: "2026-12-08", rows: [["a", "m", 1, 0, 0, 0, 0]] },
    { day: "2026-12-09", rows: [["b", "m", 1, 0, 0, 0, 0]] },
    { day: "2026-12-10", rows: [["a", "m", 2, 0, 0, 0, 0]] },
  ];
  const cols = week(week50(), days, at(10, 16));
  assert.deepEqual(cols.map((c) => c.day), ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
  assert.deepEqual(cols.map((c) => (c.used == null ? null : Math.round(c.used))), [10, 20, 30, 50, null, null, null]);
  assert.deepEqual(cols.map((c) => (c.ahead == null ? null : Math.round(c.ahead))), [null, null, null, null, 71, 86, 100]);
  assert.deepEqual(cols.map((c) => Math.round(c.even)), [14, 29, 43, 57, 71, 86, 100]);
  assert.deepEqual(cols.map((c) => c.today), [false, false, false, true, false, false, false]);
});

test("week: nothing to draw without a running window or any spend in it", () => {
  assert.deepEqual(week(null, [], at(10, 16)), []);
  assert.deepEqual(week(week50(), [{ day: "2026-12-06", rows: [["old", "m", 9, 0, 0, 0, 0]] }], at(10, 16)), []);
});
