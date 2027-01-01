// Claude Code's question dialog (its AskUserQuestion tool), read from the terminal's
// screen: the transcript has the question only once it's answered. Checked with 2.1.358.
// No Herdr here, so tests/lumify-ask.test.mjs can run it.

const OWN = "Type something else";
const OPTION = /^(?: {2}❯ | {4})(\d+)\. (.+)$/, BOX = /^\[([ ✔])\] /;
const HINT = "↑/↓ to navigate";
const join = (lines) => lines.map((l) => l.trim()).filter(Boolean).join(" ");

// { kind: "one" | "many" (several choices) | "review" (the answers, before they're sent),
//   steps: [{ name, done }], question, options: [{ key, label, note, on }],
//   own: the number that opens a line for an own answer, or null, answers: [{ name, text }] }
// or null for anything else: a dialog the screen cuts off, or one where an own answer
// was begun in the terminal.
export function parseAsk(screen) {
  const lines = (screen ?? "").split("\n").map((l) => l.trimEnd()).filter((l) => !l.startsWith("[hc]"));
  while (lines.length && !lines.at(-1)) lines.pop();
  const head = lines.findLastIndex((l) => /^ {2}Ask(?: · | {2,})\S/.test(l)), foot = lines.findLastIndex((l) => l.includes(HINT));
  if (head < 1 || foot < head || !/^─+$/.test(lines[head - 1]) || !/esc to cancel$/.test(join(lines.slice(foot)))) return null;
  const body = lines.slice(head + 1, foot);
  if (body.some((l) => /^\s*[↑↓]/.test(l))) return null;

  const one = /^ {2}Ask · (.+)$/.exec(lines[head]);
  const names = one ? [one[1]] : lines[head].trim().split(/\s{2,}/).slice(1);
  if (!one && names.pop() !== "Submit") return null;
  const steps = names.map((n) => ({ name: n.replace(/\s*✔$/, ""), done: n.endsWith("✔") }));

  const text = [], options = [];
  for (const l of body) {
    const m = OPTION.exec(l);
    if (m && Number(m[1]) === options.length + 1) options.push({ key: m[1], label: m[2], more: [] });
    else if (options.length) options.at(-1).more.push(l);
    else text.push(l.replace(/^ {2}│ ?/, ""));
  }
  const ask = { kind: "one", steps, question: join(text), options: [], own: null, answers: [] };
  if (options.length === 2 && options[0].label === "Submit answers" && options[1].label === "Cancel") {
    for (const l of text.map((l) => l.trim()).filter(Boolean)) {
      const step = steps.find((s) => l.startsWith(`${s.name}:`));
      if (step) ask.answers.push({ name: step.name, text: l.slice(step.name.length + 1).trim() });
      else if (ask.answers.length) ask.answers.at(-1).text += ` ${l}`;
    }
    return { ...ask, kind: "review", question: "" };
  }
  const own = options.pop();
  // Checkboxes only when the last line has one too: an option's own label can start with [A].
  const many = BOX.test(own?.label ?? "");
  if ((many ? own.label !== `[ ] ${OWN}` : own?.label !== OWN) || !options.length || !ask.question) return null;
  return {
    ...ask, kind: many ? "many" : "one", own: many ? null : own.key,
    // A preview drawn with characters comes as one broken line.
    options: options.map((o) => { const note = join(o.more); return { key: o.key, label: many ? o.label.replace(BOX, "") : o.label, note: note.includes("\ufffd") ? "" : note, on: many && o.label.startsWith("[✔]") }; }),
  };
}

// The line an own answer is typed in is open.
export function writing(screen) {
  const s = (screen ?? "").replace(/\s+/g, " ");
  return /^ · enter to (submit|confirm) /.test(s.slice(s.lastIndexOf(HINT) + HINT.length));
}

// Which question of how many: one with a box checked counts as done while it's still open.
export function stepOf({ kind, steps, options }) {
  const done = steps.filter((s) => s.done).length, open = kind === "many" && options.some((o) => o.on);
  return Math.min(Math.max(open ? done : done + 1, 1), steps.length);
}
