import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const jq = spawnSync("jq", ["--version"]).status === 0;
const setup = new URL("../lumiherd/mods/lumiherd-options/setup.sh", import.meta.url).pathname;
const footer = new URL("../lumiherd/mods/lumiherd/antigravity/agy-statusline.sh", import.meta.url).pathname;

// A home with Antigravity set up, and programs that answer first on the PATH.
function home(programs = {}) {
  const dir = mkdtempSync(join(tmpdir(), "lumiherd-agy-"));
  mkdirSync(join(dir, ".gemini/antigravity-cli"), { recursive: true });
  mkdirSync(join(dir, "bin"));
  for (const [name, body] of Object.entries(programs)) {
    writeFileSync(join(dir, "bin", name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(dir, "bin", name), 0o755);
  }
  return dir;
}
const run = (dir, ...args) => execFileSync("sh", [setup, ...args], { env: { HOME: dir, PATH: `${join(dir, "bin")}:${process.env.PATH}` } });
const settings = (dir) => JSON.parse(readFileSync(join(dir, ".gemini/antigravity-cli/settings.json"), "utf8"));

test("agy on: sh and the quoted script", { skip: !jq && "needs jq" }, () => {
  const dir = home();
  run(dir, "agy", "on", "/mods");
  assert.equal(settings(dir).statusLine.command, 'sh "/mods/lumiherd/antigravity/agy-statusline.sh"');
  assert.equal(settings(dir).title.command, 'sh "/mods/lumiherd/antigravity/agy-title.sh"');
});

test("agy on, Windows: Git's sh by its short path and no quote, as cmd runs it; a folder with a space by its short path", { skip: !jq && "needs jq" }, () => {
  // Git Bash's uname and cygpath: -m / is Git's folder, -ws and -ms the short paths.
  const dir = home({
    uname: "echo MINGW64_NT-10.0-26100",
    cygpath: `case "$1" in
  -m) echo "C:/Program Files/Git/" ;;
  -ws) printf '%s\\n' 'C:\\PROGRA~1\\Git\\bin\\sh.exe' ;;
  -ms) echo "$2" | sed 's#^C:/My Mods#C:/MYMODS~1#' ;;
esac`,
  });
  run(dir, "agy", "on", "C:/My Mods");
  const { statusLine, title } = settings(dir);
  assert.equal(statusLine.command, "C:\\PROGRA~1\\Git\\bin\\sh.exe C:/MYMODS~1/lumiherd/antigravity/agy-statusline.sh");
  assert.equal(title.command, "C:\\PROGRA~1\\Git\\bin\\sh.exe C:/MYMODS~1/lumiherd/antigravity/agy-title.sh");
  assert.ok(!/["']/.test(statusLine.command + title.command));
  run(dir, "agy", "on", "C:/Mods");
  assert.equal(settings(dir).statusLine.command, "C:\\PROGRA~1\\Git\\bin\\sh.exe C:/Mods/lumiherd/antigravity/agy-statusline.sh");
  run(dir, "agy", "off", "C:/My Mods");
  assert.deepEqual(settings(dir), {});
});

test("agy's status line: the saved plan stays when agy doesn't name it", { skip: !jq && "needs jq" }, () => {
  const dir = home();
  const quota = { "gemini-5h": { remaining_fraction: 0.9, reset_time: "2099-01-01T00:00:00Z", reset_in_seconds: 60 } };
  const draw = (input) => {
    execFileSync("sh", [footer], { input: JSON.stringify(input), env: { HOME: dir, PATH: process.env.PATH } });
    return JSON.parse(readFileSync(join(dir, ".cache/lumiherd/usage/antigravity.json"), "utf8"));
  };
  assert.equal(draw({ quota, plan_tier: "Google AI Pro" }).plan, "Google AI Pro");
  assert.equal(draw({ quota }).plan, "Google AI Pro");
  assert.equal(draw({ quota, plan_tier: "Google AI Ultra" }).plan, "Google AI Ultra");
});
