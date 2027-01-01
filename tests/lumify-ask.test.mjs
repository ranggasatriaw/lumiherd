import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAsk, stepOf } from "../lumiherd/mods/lumify/ask.js";
import { lumify, context } from "./fake/lumify.mjs";

// Claude Code 2.1.358's question dialog, as hc read prints it.
const RULE = "─".repeat(58), HC = "[hc] only its screen: it is blocked; history is not scrolled in this state";
const ONE = `❯ Ask me
${RULE}
  Ask · Release

  │ Shall I open the pull request now, or wait until the
  │ numbers from the second computer are in?
  ❯ 1. Open it now and add the numbers later
       The pull request is up today; the description
       gets a second edit.
    2. Wait
       1. One edit, one day later.
    3. Type something else

  ↑/↓ to navigate · enter to select · esc to cancel
${HC}`;
const TABS = (tabs, body) => `${RULE}\n  Ask  ${tabs}   Submit\n\n${body}\n\n  ↑/↓ to navigate · ←/→ to switch · enter to select · esc to cancel\n${HC}`;
const COLOR = TABS("Color   Sizes", "  Which color?\n  ❯ 1. Red\n       Choose red.\n    2. Blue\n       Choose blue.\n    3. Type something else");
const SIZES = (m = " ") => TABS("Color ✔   Sizes", `  Which sizes?\n  ❯ 1. [✔] S\n           Small\n    2. [${m}] M\n           Medium\n    3. [ ] Type something else\n       Next`);
const REVIEW = TABS("Color ✔   Sizes ✔", "  Color:  Green, please\n  Sizes:  S, L\n  ❯ 1. Submit answers\n    2. Cancel");
const WRITING = COLOR.replace("  ❯ 1. Red", "    1. Red").replace("    3. Type", "  ❯ 3. Type").replace("←/→ to switch · enter to select", "enter to submit");

test("parseAsk: one question, its text and options joined over their lines", () => {
  assert.deepEqual(parseAsk(ONE), {
    kind: "one", steps: [{ name: "Release", done: false }], question: "Shall I open the pull request now, or wait until the numbers from the second computer are in?",
    options: [{ key: "1", label: "Open it now and add the numbers later", note: "The pull request is up today; the description gets a second edit.", on: false }, { key: "2", label: "Wait", note: "1. One edit, one day later.", on: false }],
    own: "3", answers: [],
  });
});

test("parseAsk: several questions, several choices, and the review at the end", () => {
  assert.deepEqual(parseAsk(COLOR).steps, [{ name: "Color", done: false }, { name: "Sizes", done: false }]);
  const sizes = parseAsk(SIZES());
  assert.deepEqual([sizes.kind, sizes.question, sizes.steps[0].done], ["many", "Which sizes?", true]);
  assert.deepEqual(sizes.options.map((o) => [o.key, o.label, o.note, o.on]), [["1", "S", "Small", true], ["2", "M", "Medium", false]]);
  const review = parseAsk(REVIEW);
  assert.equal(review.kind, "review");
  assert.deepEqual(review.answers, [{ name: "Color", text: "Green, please" }, { name: "Sizes", text: "S, L" }]);
});

test("parseAsk: nothing for a cut-off dialog, a permission question, or plain output", () => {
  const scrolled = ONE.replace("    2. Wait", "  ↓ 2. Wait").replace("    3. Type something else", " ↑ 2 more lines · +1 more option");
  const permission = `${RULE}\n  Bash command\n\n  git push\n\n  Do you want to proceed?\n  ❯ 1. Yes\n    2. No\n\n  Esc to cancel · Tab to amend`;
  const ownChecked = SIZES().replace("3. [ ] Type", "3. [✔] Type"), ownTyped = SIZES().replace("3. [ ] Type something else", "3. [✔] XXL");
  for (const s of [ownChecked, ownTyped, null, "", "All done.", scrolled, ONE.split("\n").slice(3).join("\n"), permission, `${ONE}\n❯ next prompt`]) assert.equal(parseAsk(s), null);
});

test("parseAsk: a preview that can't be shown as text is left out", () => {
  assert.equal(parseAsk(ONE.replace("1. One edit, one day later.", "+---+\ufffd|   |\ufffd+---+")).options[1].note, "");
});

test("stepOf: the question it's at, also once a box is checked", () => {
  const sizes = SIZES(), checked = sizes.replace("Sizes   Submit", "Sizes ✔   Submit");
  assert.deepEqual([COLOR, sizes.replace("[✔] S", "[ ] S"), checked].map((s) => stepOf(parseAsk(s))), [1, 2, 2]);
});

test("parseAsk: brackets in a label aren't a checkbox", () => {
  const ask = parseAsk(COLOR.replace("1. Red", "1. [A] Red").replace("2. Blue", "2. [ ] Blue"));
  assert.deepEqual([ask.kind, ask.own, ask.options.map((o) => [o.label, o.on])], ["one", "3", [["[A] Red", false], ["[ ] Blue", false]]]);
});

test("parseAsk: an option called Submit answers is still an option", () => {
  const ask = parseAsk(COLOR.replace("1. Red", "1. Submit answers").replace("2. Blue", "2. Cancel"));
  assert.deepEqual([ask.kind, ask.question, ask.options.length], ["one", "Which color?", 2]);
});

test("parseAsk: an empty line in a long question leaves no bar behind", () => {
  assert.equal(parseAsk(ONE.replace("  │ numbers", "  │\n  │ numbers")).question, parseAsk(ONE).question);
});

// The card, with a terminal that shows `screens` one after another as keys are pressed.
async function card(screens) {
  let at = 0;
  const { H, AskCard } = await lumify("ask-card.js", { hc: ([cmd]) => { if (cmd !== "read") at++; return { code: 0, stdout: screens[Math.min(at, screens.length - 1)], stderr: "" }; } });
  const { cx, done } = context();
  cx.sleep = async () => {};
  const typed = () => H.ran.filter(([, [cmd]]) => cmd !== "read").map(([, args]) => args);
  return { H, c: new AskCard(), cx, done, typed };
}

test("a click presses the option's number, and the next question follows", async () => {
  const { H, c, cx, done, typed } = await card([COLOR, SIZES()]);
  c.press("t1", parseAsk(COLOR), "2", cx); await done();
  assert.deepEqual(typed(), [["keys", "t1", "2"]]);
  assert.equal(H.shared["lumify.asks"].t1.question, "Which sizes?");
});

test("nothing is pressed when the terminal asks something else by now", async () => {
  for (const now of [ONE, "$ ", SIZES("✔")]) {
    const { c, cx, done, typed } = await card([now]);
    c.press("t1", parseAsk(SIZES()), "1", cx); await done();
    assert.deepEqual(typed(), []);
    assert.match(c.note.text, /changed/);
  }
});

test("an answer of your own is typed only once its line is open", async () => {
  const ok = await card([COLOR, WRITING, SIZES()]);
  assert.equal(await ok.c.write("t1", parseAsk(COLOR), "Green\nplease", ok.cx), null);
  assert.deepEqual(ok.typed(), [["keys", "t1", "3"], ["send", "t1", "--force", "--", "Green\nplease"]]);
  const not = await card([COLOR, "$ "]);
  assert.match(await not.c.write("t1", parseAsk(COLOR), "Green", not.cx), /terminal/);
  assert.deepEqual(not.typed(), [["keys", "t1", "3"]]);
});

test("answering keeps the card on that agent", async () => {
  const { H, c, cx, done } = await card([COLOR, SIZES()]);
  c.press("t1", parseAsk(COLOR), "2", cx); await done();
  assert.equal(H.shared["lumify.selected"], "t1");
});

test("an own answer that didn't arrive stays in its box, and each question has its own", async () => {
  const { c, cx, done } = await card([COLOR, "$ "]);
  c.init(cx);
  const color = parseAsk(COLOR);
  c.swap("t1", color);
  c.input.type("Green");
  c.own("t1", color, cx); await done();
  assert.equal(c.input.value(), "Green");
  c.swap("t2", parseAsk(ONE));
  assert.equal(c.input.value(), "");
  c.swap("t1", color);
  assert.equal(c.input.value(), "Green");
});

test("with the line for an own answer open, a number would be typed: the card leaves it first", async () => {
  const a = await card([WRITING, SIZES()]);
  a.c.press("t1", parseAsk(COLOR), "2", a.cx); await a.done();
  assert.deepEqual(a.typed(), [["keys", "t1", "up", "2"]]);
  const sizes = SIZES().replace("  ❯ 1.", "    1.").replace("    3. [ ]", "  ❯ 3. [ ]").replace("←/→ to switch · enter to select", "enter to confirm · ctrl+g to edit in VS Code");
  const m = await card([sizes, SIZES("✔")]);
  m.c.press("t1", parseAsk(SIZES()), "right", m.cx); await m.done();
  assert.deepEqual(m.typed(), [["keys", "t1", "up", "right"]]);
  const b = await card([WRITING, SIZES()]);
  assert.equal(await b.c.write("t1", parseAsk(COLOR), "Green", b.cx), null);
  assert.deepEqual(b.typed(), [["send", "t1", "--force", "--", "Green"]]);
});

test("a question that quotes the dialog's own hint still gets its line opened first", async () => {
  const quoting = COLOR.replace("Which color?", "Should it say ↑/↓ to navigate · enter to submit · esc?");
  const { c, cx, typed } = await card([quoting, "$ "]);
  await c.write("t1", parseAsk(quoting), "Yes", cx);
  assert.deepEqual(typed(), [["keys", "t1", "3"]]);
});

test("an own answer isn't typed into the next question's line", async () => {
  const { c, cx, typed } = await card([COLOR, WRITING.replace("Which color?", "Which name?")]);
  assert.match(await c.write("t1", parseAsk(COLOR), "Green", cx), /terminal/);
  assert.deepEqual(typed(), [["keys", "t1", "3"]]);
});

test("a draft goes with its question: not to one that only reads the same, nor after an option was picked", async () => {
  const { c, cx, done } = await card([COLOR, SIZES()]);
  c.init(cx);
  const color = parseAsk(COLOR);
  c.swap("t1", color); c.input.type("/private/source");
  c.swap("t1", parseAsk(COLOR.replace("1. Red", "1. Green")));
  assert.equal(c.input.value(), "");
  c.swap("t1", color);
  assert.equal(c.input.value(), "/private/source");
  c.press("t1", color, "2", cx); await done();
  assert.equal(c.input.value(), "");
});

test("an answer on its way to one agent doesn't swallow a click for another", async () => {
  const { c, cx, done, typed } = await card([COLOR]);
  c.press("t1", parseAsk(COLOR), "1", cx); c.press("t1", parseAsk(COLOR), "2", cx); c.press("t2", parseAsk(COLOR), "2", cx);
  await done();
  assert.deepEqual(typed(), [["keys", "t1", "1"], ["keys", "t2", "2"]]);
});

// The collector: what blocked agents ask, read while the Board shows.
const layout = { id: "root", children: [{ id: "pages", active: "board" }] };
const claude = (address, status = "blocked") => ({ address, status, since: 1, app: "claude-code" });

test("the questions of blocked Claude Code agents are read, and go once answered", async () => {
  const { H, Collector } = await lumify("collect.js", { layout, agents: [claude("t1"), claude("t2", "working"), { ...claude("t3"), app: "codex" }, claude("t4")],
    hc: ([, address]) => (address === "t4" ? { code: 0, stdout: "Do you want to proceed?", stderr: "" } : { code: 0, stdout: COLOR, stderr: "" }) });
  const c = new Collector();
  await c.loadAsks("");
  assert.deepEqual(H.ran.map(([, args]) => args[1]), ["t1", "t4"]);
  assert.deepEqual(H.shared["lumify.asks"], { t1: parseAsk(COLOR) });
  H.agents = [claude("t1", "working")];
  await c.loadAsks("");
  assert.deepEqual(H.shared["lumify.asks"], {});
});

test("a slow computer doesn't hold up the questions of another", async () => {
  let pc;
  const { H, Collector } = await lumify("collect.js", { layout, agents: [claude("pc/t1"), claude("t1")],
    hc: ([, address]) => (address === "t1" ? { code: 0, stdout: COLOR, stderr: "" } : new Promise((r) => { pc = r; })) });
  const c = new Collector(), { cx, done } = context();
  c.askAll(cx);
  const all = done();
  await new Promise(setImmediate);
  assert.ok(pc);
  const spawned = []; c.askAll({ ...cx, spawn: (f) => spawned.push(f(cx)) }); await Promise.all(spawned);
  assert.deepEqual(Object.keys(H.shared["lumify.asks"] ?? {}), ["t1"]);
  pc({ code: 0, stdout: COLOR, stderr: "" }); await all;
  assert.deepEqual(Object.keys(H.shared["lumify.asks"]).sort(), ["pc/t1", "t1"]);
});

test("GitHub isn't asked for a Pull requests box that is switched off", async () => {
  const { H, Collector } = await lumify("collect.js", { options: { pull_requests: false }, spaces: [{ folder: "/w", machine: null }] });
  await new Collector().loadMine();
  assert.deepEqual(H.ran, []);
});
