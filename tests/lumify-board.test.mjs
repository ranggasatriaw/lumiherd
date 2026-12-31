import { test } from "node:test";
import assert from "node:assert/strict";
import { asksYou, lastParagraph, ending, firstSentence, nextEnded, settled, mark, merged, cardOf, cards } from "../lumiherd/mods/lumify/board.js";

const ag = (address, status, since = 100) => ({ address, status, since });
const ready = () => true;
const step = (ended, agents, was = {}, more = {}) => nextEnded(ended, { agents, was, ready, now: 1000, ...more });

test("asksYou: the last paragraph ends with a question mark", () => {
  for (const s of ["Done.\n\nWant me to open the PR?", "**Lanjut?**", "Buka PR ya? 🙂", "Pick one:\n\n\"A or B?\"", "Ready (now?)",
    "Lanjut? 👍🏽", "Lanjut? :)", "Lanjut？", "Lanjut?\n\n🙂", "Lanjut?\n\n---"]) assert.equal(asksYou(s), true, s);
  for (const s of [null, "", "Why? Because it was slow.", "Shall I?\n\nI'll wait.", "All done."]) assert.equal(asksYou(s), false, String(s));
});

test("lastParagraph and firstSentence read as plain text", () => {
  assert.equal(lastParagraph("One.\n\n**Buka PR?**"), "Buka PR?");
  assert.equal(firstSentence("## Result\n\nAll `48` tests pass. PR is open."), "All 48 tests pass.");
  assert.equal(firstSentence("Version 2.1.348 is out. Good."), "Version 2.1.348 is out.");
});

test("ending: a long last paragraph's last sentences, so its question shows", () => {
  const long = `${"This sentence only explains the background of it. ".repeat(8)}Shall I go on?`;
  assert.ok(ending(long).endsWith("Shall I go on?"));
  assert.ok(ending(long).length <= 200);
  assert.equal(ending("Short one. Go on?"), "Short one. Go on?");
  assert.equal(ending(`${"x".repeat(300)}?`), `${"x".repeat(300)}?`);
});

test("a turn that ends is read first, then placed", () => {
  const e = step({}, [ag("t1", "done")]);
  assert.equal(e.t1.place, "reading");
  assert.equal(cardOf(ag("t1", "done"), e.t1), "working");
  assert.equal(settled(e, "t1", "Lanjut?").t1.place, "needs");
  assert.equal(settled(e, "t1", "Selesai.").t1.place, "finished");
  assert.equal(settled(e, "t1", null).t1.place, "finished");
});

test("it stopped working while Lumify ran, even if already looked at", () => {
  assert.equal(step({}, [ag("t1", "idle")], { t1: "working" }).t1.place, "reading");
  assert.deepEqual(step({}, [ag("t1", "idle")]), {});
});

test("a mark holds while Herdr still says done; a newer turn replaces it", () => {
  const seen = { t1: { place: "idle", since: 100, at: 1, prMerged: null } };
  assert.equal(step(seen, [ag("t1", "done", 100)]), seen);
  assert.equal(step(seen, [ag("t1", "done", 200)]).t1.place, "reading");
});

test("work again, or a newer turn already looked at, takes it off the list", () => {
  const e = { t1: { place: "finished", since: 100, at: 1, prMerged: null } };
  assert.deepEqual(step(e, [ag("t1", "working", 150)]), {});
  assert.deepEqual(step(e, [ag("t1", "idle", 200)]), {});
  assert.equal(step(e, [ag("t1", "idle", 100)]), e);
  assert.equal(step(e, [ag("t1", "idle", null)]), e);
});

test("a missing agent goes only when its computer is ready", () => {
  const e = { "hyperion/t1": { place: "finished", since: 1, at: 1, prMerged: null } };
  assert.equal(step(e, [], {}, { ready: () => false }), e);
  assert.deepEqual(step(e, []), {});
});

test("marks move it; unread makes an item of an agent without one", () => {
  const a = ag("t1", "idle");
  assert.equal(mark({}, a, "needs", 9).t1.place, "needs");
  assert.deepEqual(mark({}, a, "needs", 9).t1, { place: "needs", since: 100, at: 9, prMerged: null });
  assert.equal(mark({ t1: { place: "needs", since: 100, at: 5, prMerged: null } }, a, "finished", 9).t1.at, 5);
});

test("a pull request merged while in Finished sends it to idle; one merged before doesn't", () => {
  const e = (place, prMerged) => ({ t1: { place, since: 1, at: 1, prMerged } });
  assert.equal(merged(e("finished", null), "t1", true).t1.place, "finished");
  assert.equal(merged(merged(e("finished", null), "t1", false), "t1", true).t1.place, "idle");
  assert.equal(merged(merged(e("needs", null), "t1", false), "t1", true).t1.place, "needs");
});

test("cards: blocked before questions, longest wait first; finished newest first", () => {
  const ended = { q: { place: "needs", since: 1, at: 10 }, f1: { place: "finished", since: 1, at: 20 }, f2: { place: "finished", since: 1, at: 30 } };
  const c = cards([ag("q", "idle"), ag("b2", "blocked", 50), ag("b1", "blocked", 40), ag("f1", "done"), ag("f2", "done"), ag("w", "working"), ag("i", "idle")], ended);
  assert.deepEqual(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.map((a) => a.address)])),
    { needs: ["b1", "b2", "q"], working: ["w"], finished: ["f2", "f1"], idle: ["i"] });
});
