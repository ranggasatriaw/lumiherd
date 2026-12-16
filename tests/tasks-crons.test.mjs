// tasks.sh: a session's scheduled prompts, read from its transcript.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(import.meta.dirname, "..", "lumiherd", "mods", "lumiherd", "tasks.sh");
const hasJq = spawnSync("jq", ["--version"]).status === 0;
const at = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
const next = Date.now() + 86400000;
const use = (id, name, input = {}) => ({ type: "assistant", message: { content: [{ type: "tool_use", id, name, input }] } });
const result = (id, minutes, toolUseResult) => ({ type: "user", timestamp: at(minutes), message: { content: [{ tool_use_id: id, type: "tool_result" }] }, toolUseResult });
const made = (id, minutes, job) => [use(`u-${job}`, "CronCreate", { prompt: `Prompt ${id}` }), result(`u-${job}`, minutes, { id: job, humanSchedule: "3 9 19 12 *", recurring: false, nextFireAt: next })];
const listed = (n, minutes, ids) => [use(`l-${n}`, "CronList"), result(`l-${n}`, minutes, { jobs: ids.map((id) => ({ id, durable: false })) })];
const crons = (entries) => {
  const dir = mkdtempSync(join(tmpdir(), "lh-tasks-"));
  const file = join(dir, "session.jsonl");
  writeFileSync(file, entries.flat().map((e) => JSON.stringify(e)).join("\n") + "\n");
  const out = execFileSync("sh", [script, file], { env: { ...process.env, XDG_CACHE_HOME: join(dir, "cache") }, encoding: "utf8" });
  return out.split("\n").filter(Boolean).map((l) => l.split("\t")).filter((f) => f[0] === "cron").map((f) => f[1]);
};

test("a job a later CronList no longer names is gone: made again after a restart, it shows once", { skip: !hasJq }, () => {
  assert.deepEqual(crons([made("a", 50, "old1"), made("b", 50, "old2"), listed(1, 40, ["old1", "old2"]),
    listed(2, 30, []), made("a", 20, "new1"), made("b", 20, "new2"), listed(3, 10, ["new1", "new2"])]), ["new1", "new2"]);
});

test("a job stays while every later CronList names it, and with none taken since", { skip: !hasJq }, () => {
  assert.deepEqual(crons([listed(1, 60, []), made("a", 50, "j1"), listed(2, 40, ["j1"]), made("b", 30, "j2")]), ["j1", "j2"]);
});

test("a deleted job is gone, as before", { skip: !hasJq }, () => {
  assert.deepEqual(crons([made("a", 50, "j1"), made("b", 50, "j2"), use("d1", "CronDelete", { id: "j1" })]), ["j2"]);
});
