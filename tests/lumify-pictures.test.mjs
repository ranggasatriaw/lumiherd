import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const py = ["python3", "python"].find((c) => spawnSync(c, ["-c", "1"]).status === 0);
const script = fileURLToPath(new URL("../lumiherd/mods/lumify/pictures.py", import.meta.url));
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mNk+M9QzwAEjDAGACcCAgEpFn4AAAAASUVORK5CYII=", "base64");

test("pictures.py: a copy per picture and size, the same name when asked again", { skip: !py && "needs python" }, () => {
  const d = mkdtempSync(join(tmpdir(), "lumify-pics-")), png = join(d, "a.png"), gone = join(d, "gone.png");
  writeFileSync(png, PNG);
  const run = (side) => JSON.parse(execFileSync(py, ["-I", script, join(d, "out"), String(side), png, gone], { encoding: "utf8" }));
  const small = run(360);
  assert.equal(small[gone], null);
  assert.ok(existsSync(join(d, "out", small[png].name)));
  assert.deepEqual([small[png].width, small[png].height], [2, 2]);
  assert.deepEqual(run(360), small);
  assert.notEqual(run(1000)[png].name, small[png].name);
});
