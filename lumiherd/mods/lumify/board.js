// The Board's rules: what a reply says, which turns ended and which card each agent
// belongs in. No Herdr here, so tests/lumify-board.test.mjs can run it.

const plain = (text) => text
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
  .replace(/[*`~]|(?<!\w)_|_(?!\w)/g, "")
  .replace(/\s+/g, " ").trim();

const paragraphs = (reply) => (reply ?? "").split(/\n\s*\n/).filter((p) => p.trim());
const words = (p) => /[\p{L}\p{N}]/u.test(p);

// A line or an emoji alone after it isn't one.
export const lastParagraph = (reply) => plain(paragraphs(reply).filter(words).pop() ?? "");

// "Lanjut? 🙂", "Lanjut? :)", "(now?)" and "A or B?" in quotes are questions too.
export const asksYou = (reply) => /[?？]$/.test(lastParagraph(reply).replace(/[\s"'”’»)\]:;\-\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]+$/u, ""));

// What fits a card's three lines, from the end: a question is a paragraph's last sentence.
export function ending(reply, max = 200) {
  const all = lastParagraph(reply).split(/(?<=[.!?])\s+/);
  while (all.length > 1 && all.join(" ").length > max) all.shift();
  return all.join(" ");
}

export function firstSentence(reply) {
  const all = paragraphs(reply);
  const text = plain(all.find((p) => !/^\s*#{1,6}\s[^\n]*$/.test(p)) ?? all[0] ?? "");
  return /^.+?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;
}

// The turns that ended, by agent: { place, since, at, prMerged }. place: "reading"
// (its reply isn't read yet), "needs", "finished" or "idle" (seen). since: when Herdr
// says its state last changed; a look at the agent leaves it alone, so a newer one is
// a newer turn. prMerged: null until its pull request was asked about.
// was: each agent's status the last time; ready(address): one that's missing was closed.
export function nextEnded(ended, { agents, was, ready, now }) {
  const next = {};
  for (const a of agents) {
    const e = ended[a.address];
    if (a.status === "working" || a.status === "blocked") continue;
    const newer = e && a.since != null && e.since != null && a.since > e.since;
    const stopped = was[a.address] === "working" || was[a.address] === "blocked";
    if (stopped || (a.status === "done" && (!e || newer))) next[a.address] = { place: "reading", since: a.since ?? null, at: a.since ?? now, prMerged: null };
    else if (e && !newer) next[a.address] = e;
  }
  const here = new Set(agents.map((a) => a.address));
  for (const [k, e] of Object.entries(ended)) if (!here.has(k) && !ready(k)) next[k] = e;
  const keys = Object.keys(next);
  return keys.length === Object.keys(ended).length && keys.every((k) => next[k] === ended[k]) ? ended : next;
}

// When each ended turn's agent was first missing though its computer is ready or no longer
// listed. Right after Herdr starts all of them are, for a moment.
export function missing(lost, ended, agents, machines, now) {
  const here = new Set(agents.map((a) => a.address)), layouts = new Map(machines.map((m) => [m.name ?? "", m.layout]));
  const out = {};
  for (const k of Object.keys(ended)) {
    const layout = layouts.get(k.includes("/") ? k.split("/")[0] : "");
    if (!here.has(k) && (layout === undefined || layout === "ready")) out[k] = lost[k] ?? now;
  }
  return out;
}

export function settled(ended, address, reply) {
  const e = ended[address];
  return e?.place === "reading" ? { ...ended, [address]: { ...e, place: asksYou(reply) ? "needs" : "finished" } } : ended;
}

export function mark(ended, agent, place, now) {
  const e = ended[agent.address] ?? { since: agent.since ?? null, at: now, prMerged: null };
  return { ...ended, [agent.address]: { place, since: e.since, at: e.at, prMerged: e.prMerged } };
}

// Merged while it's in Finished: nothing left to check, so it counts as seen. One
// already merged when the turn ended stays.
export function merged(ended, address, isMerged) {
  const e = ended[address];
  if (!e || e.prMerged === isMerged) return ended;
  const place = isMerged && e.prMerged === false && e.place === "finished" ? "idle" : e.place;
  return { ...ended, [address]: { ...e, place, prMerged: isMerged } };
}

export function cardOf(agent, entry) {
  if (agent.status === "blocked") return "needs";
  if (agent.status === "working" || entry?.place === "reading" || (!entry && agent.status === "done")) return "working";
  return entry?.place ?? "idle";
}

export function cards(agents, ended) {
  const out = { needs: [], working: [], finished: [], idle: [] };
  for (const a of agents) out[cardOf(a, ended[a.address])].push(a);
  const at = (a) => ended[a.address]?.at ?? a.since ?? 0;
  const blocked = (a) => (a.status === "blocked" ? 0 : 1);
  out.needs.sort((a, b) => blocked(a) - blocked(b) || at(a) - at(b));
  out.finished.sort((a, b) => at(b) - at(a));
  out.idle.sort((a, b) => at(b) - at(a));
  return out;
}
