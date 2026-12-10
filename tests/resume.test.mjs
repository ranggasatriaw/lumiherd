import { test } from "node:test";
import assert from "node:assert/strict";
import { chatOf, sweep, isShell } from "../lumiherd/mods/lumiherd/resume.js";

const S1 = "4996ea55-a6f8-4426-b2aa-0123456789ab", S2 = "1866d72a-e7a5-4ced-b328-b0526f691524";
const DAY = 86_400_000;

test("chatOf: the conversation's id from its transcript, nothing else", () => {
  assert.equal(chatOf(`/Users/r/.claude/projects/-Users-r-Code-x/${S1}.jsonl`), S1);
  assert.equal(chatOf(`C:\\Users\\r\\.claude\\projects\\x\\${S2}.jsonl`), S2);
  assert.equal(chatOf("/tmp/x; rm -rf ~.jsonl"), null);
  assert.equal(chatOf(null), null);
});

test("sweep: an agent seen for the first time needs its terminal's process, then is remembered", () => {
  const present = [{ address: "t1", session: S1, name: "Planner" }];
  const first = sweep({}, present, new Set(["t1"]), {}, 1000);
  assert.deepEqual(first.need, ["t1"]);
  assert.deepEqual(first.saved, {});
  const next = sweep({}, present, new Set(["t1"]), { t1: 500 }, 1000);
  assert.deepEqual(next.saved, { t1: { session: S1, name: "Planner", pid: 500, at: 1000 } });
  assert.deepEqual(next.need, []);
  assert.deepEqual(sweep(next.saved, present, new Set(["t1"]), {}, 2000).need, []);
});

test("sweep: gone from a terminal whose process changed was cut off; the same process, closed by you", () => {
  const saved = { t1: { session: S1, name: "A", pid: 500, at: 1000 }, t2: { session: S2, name: "B", pid: 600, at: 1000 } };
  const live = new Set(["t1", "t2"]);
  assert.deepEqual(sweep(saved, [], live, {}, 2000).need, ["t1", "t2"]);
  const out = sweep(saved, [], live, { t1: 900, t2: 600 }, 2000);
  assert.deepEqual(out.saved, { t1: { session: S1, name: "A", pid: 500, at: 1000, lost: true } });
  assert.deepEqual(out.lost, [{ address: "t1", session: S1, name: "A" }]);
  assert.deepEqual(sweep(out.saved, [], live, {}, 3000).need, []);
});

test("sweep: back in its terminal, or a new chat there: remembered afresh", () => {
  const saved = { t1: { session: S1, name: "A", pid: 500, at: 1000, lost: true } };
  const out = sweep(saved, [{ address: "t1", session: S2, name: "A2" }], new Set(["t1"]), { t1: 900 }, 2000);
  assert.deepEqual(out.saved, { t1: { session: S2, name: "A2", pid: 900, at: 2000 } });
  assert.deepEqual(out.lost, []);
});

test("sweep: a terminal not listed is kept for three days (Herdr may still be bringing it back)", () => {
  const saved = { t1: { session: S1, name: "A", pid: 500, at: 1000 } };
  assert.deepEqual(sweep(saved, [], new Set(), {}, 1000 + DAY).saved, saved);
  assert.deepEqual(sweep(saved, [], new Set(), {}, 1000 + 4 * DAY).saved, {});
});

test("isShell: only a shell takes a typed command", () => {
  for (const n of ["zsh", "-zsh", "bash", "fish", "pwsh", "powershell.exe", "/bin/zsh"]) assert.equal(isShell(n), true, n);
  for (const n of ["vim", "claude", "node", "", null]) assert.equal(isShell(n), false, String(n));
});

test("sweep: an agent whose conversation isn't known yet leaves what's remembered alone", () => {
  const saved = { t1: { session: S1, name: "A", pid: 500, at: 1000 } };
  const out = sweep(saved, [{ address: "t1", session: null, name: "A" }], new Set(["t1"]), {}, 2000);
  assert.deepEqual(out, { saved, need: [], lost: [] });
});
