import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const py = ["python3", "python"].find((c) => spawnSync(c, ["-c", "1"]).status === 0);
const script = new URL("../lumiherd/mods/lumiherd/claude-info.py", import.meta.url).pathname;

// window(model, used) for each case, with settings as ~/.claude/settings.json (null: none).
function windows(settings, cases) {
  const home = mkdtempSync(join(tmpdir(), "lumiherd-info-"));
  mkdirSync(join(home, ".claude"), { recursive: true });
  if (settings != null) writeFileSync(join(home, ".claude", "settings.json"), typeof settings === "string" ? settings : JSON.stringify(settings));
  const code = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("info", sys.argv[1])
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
print(json.dumps([m.window(mid, used) for mid, used in json.loads(sys.argv[2])]))`;
  return JSON.parse(execFileSync(py, ["-c", code, script, JSON.stringify(cases)], { encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home } }));
}

test("window: the context is measured against where Claude Code compacts on its own", { skip: !py && "needs python" }, () => {
  assert.deepEqual(windows(null, [["claude-fable-5-2", 150_000], ["claude-opus-5-5[1m]", 370_000], ["claude-sonnet-4-5", 90_000]]),
    [400_000, 400_000, 200_000]);
});

test("window: past the auto-compact window, the model's own", { skip: !py && "needs python" }, () => {
  assert.deepEqual(windows(null, [["claude-fable-5-2", 450_000], ["claude-sonnet-4-5", 250_000]]), [1_000_000, 400_000]);
});

test("window: autoCompactWindow in settings.json, when it's a size", { skip: !py && "needs python" }, () => {
  assert.deepEqual(windows({ autoCompactWindow: 250_000 }, [["claude-fable-5-2", 100_000]]), [250_000]);
  assert.deepEqual(windows({ autoCompactWindow: 2_000_000 }, [["claude-fable-5-2", 100_000]]), [1_000_000]);
  assert.deepEqual(windows({ autoCompactWindow: "auto" }, [["claude-fable-5-2", 100_000]]), [400_000]);
  assert.deepEqual(windows("{ not json", [["claude-fable-5-2", 100_000]]), [400_000]);
});
