import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { further, agyQuota, agyReset } from "../lumiherd/mods/lumiherd-usage/limits.js";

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

// One run of the status line for a session whose last reply was at `replied`
// (or its replies: { at, entrypoint }).
function draw(home, session, replied, used) {
  const transcript = join(home, `${session}.jsonl`);
  writeFileSync(transcript, [replied].flat().map((r) => (typeof r === "number" ? { at: r } : r)).map(({ at, entrypoint }) =>
    `${JSON.stringify({ type: "assistant", entrypoint, timestamp: new Date(at * 1000).toISOString(), message: { usage: {} } })}\n`).join(""));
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

test("status line: a reply Claude Desktop got in the same session isn't this one's", { skip: !jq && "needs jq" }, () => {
  const home = mkdtempSync(join(tmpdir(), "lumiherd-usage-"));
  mkdirSync(join(home, ".cache/lumiherd/usage"), { recursive: true });
  writeFileSync(join(home, ".claude.json"), JSON.stringify({ oauthAccount: {} }));
  const now = Math.floor(Date.now() / 1000);
  assert.equal(draw(home, "busy", now - 60, 33).used_percentage, 33);
  const mine = { at: now - 3600, entrypoint: "cli" }, desktop = { at: now - 5, entrypoint: "claude-desktop" };
  assert.equal(draw(home, "both", [mine, desktop], 27).used_percentage, 33);
  assert.equal(draw(home, "both", [desktop], 27).used_percentage, 33);
  assert.deepEqual(draw(home, "both", [desktop, { at: now - 2, entrypoint: "cli" }], 34), { used_percentage: 34, resets_at: 9_000_000_000, as_of: now - 2 });
});

test("status line: a saved limit that doesn't say when gives way", { skip: !jq && "needs jq" }, () => {
  const home = mkdtempSync(join(tmpdir(), "lumiherd-usage-"));
  mkdirSync(join(home, ".cache/lumiherd/usage"), { recursive: true });
  writeFileSync(join(home, ".claude.json"), JSON.stringify({ oauthAccount: {} }));
  writeFileSync(join(home, ".cache/lumiherd/usage/claude.json"), JSON.stringify({ at: 1, five_hour: null, seven_day: { used_percentage: 95, resets_at: 9_000_000_000 } }));
  const now = Math.floor(Date.now() / 1000);
  assert.equal(draw(home, "busy", now - 60, 7).used_percentage, 7);
});

// What `agy usage --json` prints (agy 1.5.30), without the texts.
const asked = JSON.stringify({ status: "SUCCESS", command: { name: "usage", data: { groups: [
  { name: "Gemini Models", buckets: [
    { id: "gemini-weekly", window: "weekly", remaining_fraction: 0.95, reset_time: "2026-12-18T13:42:23Z" },
    { id: "gemini-5h", window: "5h", remaining_fraction: 0.85, reset_time: "2026-12-17T20:51:32Z" }] },
  { name: "Claude and GPT models", buckets: [
    { id: "3p-weekly", window: "weekly", remaining_fraction: 1 },
    { id: "3p-5h", window: "5h", remaining_fraction: 1 }] }] } } });

test("agyQuota: agy's own answer, as the buckets its status line saves", () => {
  const r = agyQuota(asked, 1000);
  assert.equal(r.at, 1000);
  assert.deepEqual(Object.keys(r.quota).sort(), ["3p-5h", "3p-weekly", "gemini-5h", "gemini-weekly"]);
  assert.deepEqual(r.quota["gemini-5h"], { remaining_fraction: 0.85, reset_time: "2026-12-17T20:51:32Z" });
  assert.equal(r.quota["3p-weekly"].remaining_fraction, 1);
});

test("agyQuota: no limits in the answer is no reading", () => {
  assert.equal(agyQuota("", 1000), null);
  assert.equal(agyQuota("Error: You are not logged into Antigravity.", 1000), null);
  assert.equal(agyQuota(JSON.stringify({ status: "SUCCESS", command: { data: { groups: [] } } }), 1000), null);
  assert.equal(agyQuota(JSON.stringify({ status: "ERROR" }), 1000), null);
});

test("agyReset: the reset time it names, else counted from the reading", () => {
  assert.equal(agyReset({ reset_time: "2026-12-17T20:51:32Z", reset_in_seconds: 5 }, 1000), Date.parse("2026-12-17T20:51:32Z") / 1000);
  assert.equal(agyReset({ reset_in_seconds: 60 }, 1000), 1060);
  assert.equal(agyReset({ remaining_fraction: 1 }, 1000), null);
});
