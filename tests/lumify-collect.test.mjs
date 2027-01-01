import { test } from "node:test";
import assert from "node:assert/strict";
import { lumify, context } from "./fake/lumify.mjs";

const NOW = 1_000_000;
const ok = (stdout) => ({ code: 0, stdout, stderr: "" });
const no = (stderr = "") => ({ code: 1, stdout: "", stderr });
const claude = (address, status = "done", since = 100) => ({ address, status, since, app: "claude-code" });
const entry = (more) => ({ place: "finished", since: 100, at: 1, prMerged: null, ...more });
const pr = (number, more) => ({ number, title: `PR ${number}`, url: `https://github.com/me/app/pull/${number}`, state: "OPEN", mergeStateStatus: "CLEAN", statusCheckRollup: [], ...more });

// Runs f with the clock at a time the test sets.
async function at(f) {
  const real = Date.now;
  let now = NOW;
  Date.now = () => now;
  try { await f((ms) => { now += ms; }); } finally { Date.now = real; }
}

test("a turn whose reply can't be read is finished after five seconds, without the last turn's reply", () => at(async (wait) => {
  const { H, Collector } = await lumify("collect.js", { agents: [claude("t1")], shared: { "lumify.ended": { t1: entry({ place: "reading" }) } }, exec: () => { throw new Error("no python"); } });
  const c = new Collector(), { cx, done } = context();
  c.info.t1 = { transcript: "/s.jsonl" };
  c.turns.t1 = { reply: "The turn before.", pr: null, picture: null, screen: null };
  c.tick(cx); wait(1500); c.tick(cx); await done();
  assert.equal(H.shared["lumify.ended"].t1.place, "reading");
  wait(5000); c.tick(cx); await done();
  assert.equal(H.shared["lumify.ended"].t1.place, "finished");
  assert.equal(H.shared["lumify.agents"].t1.reply, null);
}));

test("an agent's pull request is the one its reply names, not one a tool printed", async () => {
  const last = { reply: "Done. PR: https://github.com/me/app/pull/7", links: ["https://github.com/me/app/pull/7", "https://github.com/other/lib/pull/999"] };
  const { H, Collector } = await lumify("collect.js", { agents: [claude("t1")], exec: (cmd, args) => (cmd === "gh" ? ok(JSON.stringify(pr(7))) : args[1] === "1" ? ok("") : ok(JSON.stringify(last))) });
  const c = new Collector();
  c.info.t1 = { transcript: "/s.jsonl" };
  await c.read("t1"); await c.loadPr("t1");
  assert.equal(H.ran.find(([cmd]) => cmd === "gh")[1][2], "https://github.com/me/app/pull/7");
});

test("a new turn doesn't keep the turn before's pull request", () => at(async (wait) => {
  const { H, Collector } = await lumify("collect.js", { agents: [claude("t1")], shared: { "lumify.ended": { t1: entry({ place: "reading" }) } }, exec: (cmd, args) => (args[1] === "1" ? ok("") : args[0] === "-c" ? ok('{"reply":"Done."}') : no()) });
  const c = new Collector(), { cx, done } = context();
  c.info.t1 = { transcript: "/s.jsonl", folder: "/not/a/repo" };
  c.prs.t1 = { url: "u", number: 1 };
  c.tick(cx); wait(1500); c.tick(cx); await done();
  assert.equal(H.shared["lumify.agents"].t1.pr, null);
}));

test("a picture whose file is gone keeps the copy made earlier", async () => {
  const old = { small: "data/lumify/s.png", large: "data/lumify/l.png", from: "/tmp/shot.png" };
  const { Collector } = await lumify("collect.js", { agents: [claude("t1")], shared: { "lumify.agents": { t1: { picture: old } } },
    exec: (_cmd, args) => (args[1] === "1" ? ok("") : args[0] === "-I" ? ok('{"/tmp/shot.png": null}') : ok('{"reply":"Done.","pictures":[{"path":"/tmp/shot.png"}]}')) });
  const c = new Collector();
  c.info.t1 = { transcript: "/s.jsonl" };
  await c.read("t1");
  assert.deepEqual(c.turns.t1.picture, old);
});

test("while Herdr doesn't list an agent yet, its place and what it said stay", () => at(async (wait) => {
  const facts = { reply: "Done.", picture: null }, ended = { "hyperion/t1": entry({ place: "idle" }), t1: entry() };
  const { H, Collector } = await lumify("collect.js", { machines: [], shared: { "lumify.ended": ended, "lumify.agents": { t1: facts, gone: facts } } });
  const c = new Collector(), { cx } = context();
  c.tick(cx); wait(5000); c.tick(cx); c.publish();
  assert.deepEqual(H.shared["lumify.ended"], ended);
  assert.deepEqual(H.shared["lumify.agents"], { t1: facts });
  wait(60000); c.tick(cx);
  assert.deepEqual(H.shared["lumify.ended"], {});
}));

test("git is asked on another computer only where an agent runs", async () => {
  const spaces = [{ folder: "/here", machine: null }, { folder: "/prod", machine: "prod" }, { folder: "/away", machine: "away" }, { folder: "/pc", machine: "pc" }];
  const { H, Collector } = await lumify("collect.js", { spaces, agents: [claude("pc/t1"), claude("away/t1")], machines: [{ name: null, layout: "ready" }, { name: "prod", layout: "ready" }, { name: "away", layout: "loading" }, { name: "pc", layout: "ready" }] });
  await new Collector().loadMine();
  assert.deepEqual(H.ran.filter(([cmd]) => cmd === "git").map(([, , o]) => o.on ?? null), [null, "pc"]);
});

test("the Pull requests tab keeps a repo's list when GitHub doesn't answer, and says so", async () => {
  let gh = () => ok(JSON.stringify([pr(1)]));
  const { H, Collector } = await lumify("collect.js", { spaces: [{ folder: "/w", machine: null }], exec: (cmd) => (cmd === "gh" ? gh() : ok("https://github.com/me/app.git")) });
  const c = new Collector(), list = () => H.shared["lumify.prs"].list.map((p) => p.ref);
  await c.loadMine();
  assert.deepEqual([list(), H.shared["lumify.prs"].error], [["app #1"], null]);
  for (const fail of [() => no("dial tcp: no such host"), () => no("run gh auth login"), () => { throw new Error("not found"); }]) {
    gh = fail;
    await c.loadMine();
    assert.deepEqual(list(), ["app #1"]);
    assert.ok(H.shared["lumify.prs"].error);
  }
  gh = () => ok("[]");
  await c.loadMine();
  assert.deepEqual(H.shared["lumify.prs"], { list: [], error: null });
});

test("before Herdr lists the spaces, nothing is said about pull requests", async () => {
  const { H, Collector } = await lumify("collect.js");
  await new Collector().loadMine();
  assert.equal(H.shared["lumify.prs"], undefined);
});

test("a picture comes with the size of its large copy, when that is known", async () => {
  for (const size of [{ width: 1000, height: 542 }, { width: null, height: null }]) {
    const { Collector } = await lumify("collect.js", { agents: [claude("t1")],
      exec: (_cmd, args) => (args[1] === "1" ? ok("") : args[0] === "-I" ? ok(JSON.stringify({ "/shot.png": { name: `${args[3]}.png`, ...size } })) : ok('{"reply":"Done.","pictures":[{"path":"/shot.png"}]}')) });
    const c = new Collector();
    c.info.t1 = { transcript: "/s.jsonl" };
    await c.read("t1");
    assert.deepEqual(c.turns.t1.picture, { small: "data/lumify/360.png", large: "data/lumify/2000.png", from: "/shot.png", ...size });
  }
});
