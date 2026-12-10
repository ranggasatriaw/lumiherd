import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { further } from "../lumiherd/mods/lumiherd-usage/limits.js";

const week = (used, as_of, resets_at = 9_000_000_000) => ({ used_percentage: used, resets_at, ...(as_of == null ? {} : { as_of }) });

test("further: in one window the reading from the later reply, even with less used (a reset)", () => {
  assert.deepEqual(further(week(95, 1000), week(7, 2000)), week(7, 2000));
  assert.deepEqual(further(week(7, 2000), week(95, 1000)), week(7, 2000));
});

test("further: a later window wins; readings that don't say when go by more used", () => {
  assert.deepEqual(further(week(95, 2000, 5000), week(3, 1000, 9000)), week(3, 1000, 9000));
  assert.deepEqual(further(week(40), week(60)), week(60));
  assert.deepEqual(further(week(98), week(7, 2000)), week(98));
  assert.deepEqual(further(null, week(7, 2000)), week(7, 2000));
  assert.equal(further(null, null), null);
});

const jq = spawnSync("jq", ["--version"]).status === 0;
const script = new URL("../lumiherd/mods/lumiherd/claude-statusline.sh", import.meta.url).pathname;

// One run of the status line for a session whose last reply was at `replied`.
function draw(home, session, replied, used) {
  const transcript = join(home, `${session}.jsonl`);
  writeFileSync(transcript, `${JSON.stringify({ type: "assistant", timestamp: new Date(replied * 1000).toISOString(), message: { usage: {} } })}\n`);
  const input = { session_id: session, transcript_path: transcript, model: { id: "claude-fable-5-2", display_name: "Fable" },
    rate_limits: { seven_day: { used_percentage: used, resets_at: 9_000_000_000 } } };
  execFileSync("sh", [script], { input: JSON.stringify(input), env: { HOME: home, PATH: process.env.PATH } });
  return JSON.parse(readFileSync(join(home, ".cache/lumiherd/usage/claude.json"), "utf8")).seven_day;
}

test("status line: a session that replied later replaces the saved limit, an idle one doesn't", { skip: !jq && "needs jq" }, () => {
  const home = mkdtempSync(join(tmpdir(), "lumiherd-usage-"));
  mkdirSync(join(home, ".cache/lumiherd/usage"), { recursive: true });
  writeFileSync(join(home, ".claude.json"), JSON.stringify({ oauthAccount: {} }));
  const now = Math.floor(Date.now() / 1000);
  assert.equal(draw(home, "busy", now - 600, 95).used_percentage, 95);
  assert.deepEqual(draw(home, "busy", now - 60, 7), { used_percentage: 7, resets_at: 9_000_000_000, as_of: now - 60 });
  assert.equal(draw(home, "idle", now - 3600, 95).used_percentage, 7);
  assert.equal(draw(home, "busy", now - 30, 8).used_percentage, 8);
});

test("status line: a saved limit that doesn't say when gives way", { skip: !jq && "needs jq" }, () => {
  const home = mkdtempSync(join(tmpdir(), "lumiherd-usage-"));
  mkdirSync(join(home, ".cache/lumiherd/usage"), { recursive: true });
  writeFileSync(join(home, ".claude.json"), JSON.stringify({ oauthAccount: {} }));
  writeFileSync(join(home, ".cache/lumiherd/usage/claude.json"), JSON.stringify({ at: 1, five_hour: null, seven_day: { used_percentage: 95, resets_at: 9_000_000_000 } }));
  const now = Math.floor(Date.now() / 1000);
  assert.equal(draw(home, "busy", now - 60, 7).used_percentage, 7);
});
