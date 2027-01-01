import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const py = ["python3", "python"].find((c) => spawnSync(c, ["-c", "1"]).status === 0);
const read = (p) => readFileSync(fileURLToPath(new URL(`../lumiherd/mods/${p}`, import.meta.url)), "utf8");
const user = (text) => ({ type: "user", timestamp: "2026-12-31T12:00:00Z", message: { content: text } });
const said = (text) => ({ type: "assistant", timestamp: "2026-12-31T12:00:05Z", message: { id: text, content: [{ type: "text", text }] } });

function last(...entries) {
  const path = join(mkdtempSync(join(tmpdir(), "lumify-last-")), "s.jsonl");
  writeFileSync(path, entries.map((e) => JSON.stringify(e)).join("\n"));
  return JSON.parse(execFileSync(py, ["-c", read("lumify/last_prompt.py"), read("lumiherd-prompts/prompts.py"), path], { encoding: "utf8" }));
}

test("last_prompt.py: the last prompt with its reply", { skip: !py && "needs python" }, () => {
  assert.equal(last(user("one"), said("First."), user("two"), said("Second.")).reply, "Second.");
  assert.equal(last(), null);
});

test("last_prompt.py: a prompt just sent has no reply yet", { skip: !py && "needs python" }, () => {
  const p = last(user("one"), said("First."), user("two"));
  assert.deepEqual([p.text, p.reply], ["two", ""]);
});

test("last_prompt.py: a note Claude Code added after the reply isn't a prompt", { skip: !py && "needs python" }, () => {
  assert.equal(last(user("one"), said("First."), user("<some-note/>\nThe conversation was summarized")).reply, "First.");
});

test("last_prompt.py: a turn longer than the part read first is still found whole", { skip: !py && "needs python" }, () => {
  const tool = { type: "user", timestamp: "2026-12-31T12:00:01Z", message: { content: [{ type: "tool_result", content: "é".repeat(1_000_000) }] } };
  const p = last(user("one"), said("First."), user("two"), ...Array(5).fill(tool), said("Second."));
  assert.deepEqual([p.text, p.reply], ["two", "Second."]);
});

test("last_prompt.py: a message queued while the agent works isn't its prompt", { skip: !py && "needs python" }, () => {
  const tool = { type: "user", timestamp: "2026-12-31T12:00:01Z", message: { content: [{ type: "tool_result", content: "x".repeat(1_000_000) }] } };
  const queued = { type: "attachment", timestamp: "2026-12-31T12:00:02Z", attachment: { type: "queued_command", prompt: "also this" } };
  const p = last(user("one"), said("First."), user("two"), ...Array(5).fill(tool), queued, said("Second."));
  assert.deepEqual([p.text, p.also.map((a) => a.text), p.reply], ["two", ["also this"], "Second."]);
});
