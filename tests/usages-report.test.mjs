import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const py = ["python3", "python"].find((c) => spawnSync(c, ["-c", "1"]).status === 0);
const script = new URL("../lumiherd/mods/lumiherd-usage/api-cost.py", import.meta.url).pathname;
const lines = (list) => list.map((e) => JSON.stringify(e)).join("\n") + "\n";
const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();

function report(home) {
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  return JSON.parse(execFileSync(py, [script, "--report"], { encoding: "utf8", env }));
}

test("report: what Claude Code spent in the last hour, by project and model", { skip: !py && "needs python" }, () => {
  const home = mkdtempSync(join(tmpdir(), "lumiherd-report-"));
  const dir = join(home, ".claude", "projects", "x");
  mkdirSync(dir, { recursive: true });
  const call = (id, minutes, cwd) => ({ type: "assistant", requestId: id, timestamp: ago(minutes), cwd,
    message: { model: "claude-sonnet-5-5", usage: { input_tokens: 1_000_000, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } });
  writeFileSync(join(dir, "a.jsonl"), lines([call("r1", 10, "/work/alpha"), call("r2", 20, "/work/alpha")]));
  writeFileSync(join(dir, "b.jsonl"), lines([call("r3", 180, "/work/beta")]));
  const out = report(home);
  assert.equal(out.recent.minutes, 60);
  assert.deepEqual(out.recent.rows, [["alpha", "Sonnet 5.5", 4, 2_000_000, 0, 0, 0]]);
});

test("report: Codex's tokens by day, project and model, each step once", { skip: !py && "needs python" }, () => {
  const home = mkdtempSync(join(tmpdir(), "lumiherd-report-"));
  const dir = join(home, ".codex", "sessions", "2026", "12", "10");
  mkdirSync(dir, { recursive: true });
  const count = (minutes, input, cached, output) => ({ type: "event_msg", timestamp: ago(minutes),
    payload: { type: "token_count", info: { total_token_usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: output } } } });
  writeFileSync(join(dir, "rollout-1.jsonl"), lines([
    { type: "session_meta", timestamp: ago(30), payload: { cwd: "/work/gamma" } },
    { type: "turn_context", timestamp: ago(30), payload: { model: "gpt-6.1-sol" } },
    count(29, 1000, 600, 50),
    count(28, 1000, 600, 50),
    { type: "event_msg", timestamp: ago(27), payload: { type: "token_count", info: null } },
    count(26, 3000, 2000, 90),
  ]));
  const out = report(home);
  const rows = out.codex.flatMap((d) => d.rows);
  assert.deepEqual(rows, [["gamma", "gpt-6.1-sol", 0, 1000, 90, 2000, 0]]);
  assert.equal(out.codex.length, out.days.length);
});
