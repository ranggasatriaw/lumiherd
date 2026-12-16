// claude-code/install.py: copies the Claude Code mods and lists them in settings.json's env.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, delimiter } from "node:path";

const py = ["python3", "python"].find((p) => spawnSync(p, ["--version"]).status === 0);
const script = join(import.meta.dirname, "..", "claude-code", "install.py");
const run = (home) => execFileSync(py, [script], { env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: "utf8" });
const settings = (home) => JSON.parse(readFileSync(join(home, ".claude", "settings.json"), "utf8"));
const home = (content) => {
  const h = mkdtempSync(join(tmpdir(), "lh-cc-"));
  mkdirSync(join(h, ".claude"));
  if (content !== undefined) writeFileSync(join(h, ".claude", "settings.json"), content);
  return h;
};

test("installs the mod and lists it, keeping the rest of the settings", { skip: !py }, () => {
  const h = home(JSON.stringify({ model: "x", permissions: { deny: ["a"] } }));
  assert.match(run(h), /tool-fold installed/);
  assert.ok(existsSync(join(h, ".claude", "mods", "tool-fold", "hooks", "register.tsx")));
  assert.deepEqual(settings(h), { model: "x", permissions: { deny: ["a"] }, env: { CLAUDE_CODE_PLUGIN_DIRS: "~/.claude/mods/tool-fold" } });
  const before = readFileSync(join(h, ".claude", "settings.json"), "utf8");
  run(h);
  assert.equal(readFileSync(join(h, ".claude", "settings.json"), "utf8"), before);
});

test("adds to a list that is already there, and makes the file when there is none", { skip: !py }, () => {
  const h = home(JSON.stringify({ env: { CLAUDE_CODE_PLUGIN_DIRS: "/other/mod", A: "1" } }));
  run(h);
  assert.deepEqual(settings(h).env, { CLAUDE_CODE_PLUGIN_DIRS: ["/other/mod", "~/.claude/mods/tool-fold"].join(delimiter), A: "1" });
  const none = home();
  run(none);
  assert.equal(settings(none).env.CLAUDE_CODE_PLUGIN_DIRS, "~/.claude/mods/tool-fold");
});

test("does nothing without Claude Code, and leaves a broken settings file alone", { skip: !py }, () => {
  const bare = mkdtempSync(join(tmpdir(), "lh-cc-"));
  assert.equal(run(bare), "");
  assert.ok(!existsSync(join(bare, ".claude")));
  const h = home("{ not json");
  assert.equal(spawnSync(py, [script], { env: { ...process.env, HOME: h, USERPROFILE: h } }).status, 1);
  assert.equal(readFileSync(join(h, ".claude", "settings.json"), "utf8"), "{ not json");
});
