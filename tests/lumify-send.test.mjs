import { test } from "node:test";
import assert from "node:assert/strict";
import { lumify, context } from "./fake/lumify.mjs";

const layout = { id: "root", children: [{ id: "agent-body", active: "summary" }] };
const ag = (address, status = "idle") => ({ address, status, since: 1, space_name: "app", program: { name: "Claude Code" } });

async function box(state) {
  const { H, Summary } = await lumify("agent.js", { layout, ...state });
  const s = new Summary(), { cx, done } = context();
  s.init(cx);
  const draw = async () => { s.render(cx); await done(); };
  await draw();
  return { H, s, cx, done, draw };
}

test("the agent you started writing to stays, whoever needs you next", async () => {
  const { H, s, draw } = await box({ agents: [ag("t1", "working"), ag("t2")] });
  s.input.type("yes, dele");
  H.agents = [ag("t1", "working"), ag("t2", "blocked")];
  await draw();
  assert.deepEqual([s.boxFor, s.input.value()], ["t1", "yes, dele"]);
});

test("what you write while a message is on its way stays in the box", async () => {
  let answer;
  const { s, cx, done } = await box({ agents: [ag("t1")], hc: () => new Promise((r) => { answer = r; }) });
  s.input.type("first");
  s.send("first", cx);
  s.input.type("second");
  await new Promise(setImmediate);
  answer({ code: 0, stdout: "", stderr: "" });
  await done();
  assert.equal(s.input.value(), "second");
});

test("a message that didn't arrive comes back, above what you wrote since", async () => {
  let answer;
  const { s, cx, done } = await box({ agents: [ag("t1")], hc: () => new Promise((r) => { answer = r; }) });
  s.input.type("first");
  s.send("first", cx);
  s.input.type("second");
  await new Promise(setImmediate);
  answer({ code: 1, stdout: "", stderr: "" });
  await done();
  assert.equal(s.input.value(), "first\nsecond");
  assert.match(s.note.text, /^Not sent/);
});

test("a message to one agent doesn't hold up another's", async () => {
  const sent = [];
  const { H, s, cx, draw } = await box({ agents: [ag("t1"), ag("t2")], shared: { "lumify.selected": "t1" }, hc: (args) => { sent.push(args[1]); return new Promise(() => {}); } });
  s.send("to one", cx);
  H.shared["lumify.selected"] = "t2";
  s.render({ ...cx, spawn: (f) => f(cx) });
  await new Promise(setImmediate);
  s.send("to two", cx);
  await new Promise(setImmediate);
  assert.deepEqual(sent, ["t1", "t2"]);
});
