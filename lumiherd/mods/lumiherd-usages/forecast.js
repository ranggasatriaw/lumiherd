// Whether a weekly limit lasts to its reset, and which projects it went to. Nothing
// here touches the app, so it runs under node.
//
// Time is counted in usable hours, 8 to midnight local time: a night adds no use,
// and counting it would make the same pace look slower each morning.

const DAY_START = 8;
const HOUR = 3_600_000;
const WEEK = 7 * 24 * HOUR;
const USABLE_DAY = (24 - DAY_START) * HOUR;
// A reading this near the limit at its reset is too close to call safe.
const TIGHT = 85;

const midnight = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
// With setHours, not by adding 24 hours: a day with a clock change is 23 or 25 long.
const nextMidnight = (ms) => { const d = new Date(ms); d.setHours(24, 0, 0, 0); return d.getTime(); };
const dayStart = (ms) => { const d = new Date(ms); d.setHours(DAY_START, 0, 0, 0); return d.getTime(); };

export function usable(from, to) {
  let sum = 0;
  for (let day = midnight(from); day < to; day = nextMidnight(day)) {
    const a = Math.max(from, dayStart(day)), b = Math.min(to, nextMidnight(day));
    if (b > a) sum += b - a;
  }
  return sum;
}

// The time at which `left` more usable milliseconds have passed since `from`.
function after(from, left) {
  let at = from;
  for (let i = 0; i < 16; i++) {
    const a = Math.max(at, dayStart(at)), end = nextMidnight(at);
    if (end - a >= left) return a + left;
    left -= Math.max(0, end - a);
    at = end;
  }
  return at;
}

// limit: { used (%), resetsAt (ms) } of a weekly limit. even: the % an even pace
// would be at now; heading: the % at the reset if the week goes on as it has
// (its first hours count as one usable day, or they'd project to several hundred);
// runsOut: when it reaches 100%, if before the reset. Null without a running window.
export function forecast(limit, now) {
  if (!limit?.resetsAt || limit.resetsAt <= now) return null;
  const start = limit.resetsAt - WEEK;
  const all = usable(start, limit.resetsAt), gone = usable(start, now);
  if (!all) return null;
  const used = Math.max(0, limit.used ?? 0);
  const heading = (used / Math.max(gone, USABLE_DAY)) * all;
  if (used >= 100) return { even: (gone / all) * 100, heading, verdict: "out", runsOut: null };
  const verdict = heading > 100 ? "over" : heading >= TIGHT ? "tight" : "ok";
  const rate = used / Math.max(gone, USABLE_DAY);
  return { even: (gone / all) * 100, heading, verdict, runsOut: verdict === "over" ? after(now, (100 - used) / rate) : null };
}

// A time's local day as the report names days ("2026-12-07").
export function dayOf(ms) {
  const d = new Date(ms), two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

// Each project's part of what the report's days from `since` on cost (rows:
// [project, model, cost, …]), most first; past `most` projects, the rest as one
// with no name.
export function shares(days, since, most) {
  const by = {};
  for (const d of days) if (d.day >= since) for (const r of d.rows ?? []) by[r[0]] = (by[r[0]] ?? 0) + (r[2] ?? 0);
  const list = Object.entries(by).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
  const total = list.reduce((s, [, c]) => s + c, 0);
  if (!total) return [];
  const round = (n) => Math.round((n / total) * 1000) / 1000;
  const rest = list.slice(most).reduce((s, [, c]) => s + c, 0);
  return [...list.slice(0, most).map(([name, c]) => ({ name, share: round(c) })), ...(rest > 0 ? [{ name: null, share: round(rest) }] : [])];
}

// The window as a column per day, for a chart: used, the % by that day's end (what
// the days cost, as parts of what's used now; today: what's used now); ahead, the
// % a day to come ends at on this pace; even, where an even pace ends that day.
// Days with no usable hours in the window (it resets at 8) have no column.
export function week(limit, days, now) {
  const f = forecast(limit, now);
  if (!f) return [];
  const start = limit.resetsAt - WEEK, all = usable(start, limit.resetsAt), gone = usable(start, now);
  const cost = {};
  for (const d of days) if (d.day >= dayOf(start)) cost[d.day] = (d.rows ?? []).reduce((s, r) => s + (r[2] ?? 0), 0);
  const total = Object.values(cost).reduce((s, c) => s + c, 0);
  if (!total) return [];
  const used = Math.max(0, limit.used ?? 0), rate = used / Math.max(gone, USABLE_DAY);
  const out = [];
  let sum = 0;
  for (let day = midnight(start); day < limit.resetsAt; day = nextMidnight(day)) {
    const from = Math.max(day, start), end = Math.min(nextMidnight(day), limit.resetsAt), name = dayOf(day);
    sum += cost[name] ?? 0;
    if (!usable(from, end)) continue;
    const today = from <= now && now < end;
    out.push({ day: name, today, even: (usable(start, end) / all) * 100,
      used: today ? used : end <= now ? (sum / total) * used : null,
      ahead: end > now && !today ? used + rate * usable(now, end) : null });
  }
  return out;
}
