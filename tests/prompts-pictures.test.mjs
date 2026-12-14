import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { picturesOf } from "../lumiherd/mods/lumiherd-prompts/pictures.js";

const py = ["python3", "python"].find((c) => spawnSync(c, ["-c", "1"]).status === 0);
const dir = new URL("../lumiherd/mods/lumiherd-prompts/", import.meta.url).pathname;

test("picturesOf: newest first, once each, with its prompt", () => {
  const rows = picturesOf([
    { at: "2026-12-14T10:00:00Z", pictures: [{ path: "/Users/r/a.png", at: "2026-12-14T10:01:00Z" }, { path: "/Users/r/shots/b.png", at: "2026-12-14T10:02:00Z" }] },
    { at: "2026-12-14T09:00:00Z", pictures: [{ path: "/Users/r/a.png", at: "2026-12-14T09:01:00Z" }, { path: "C:\\work\\c.png", at: "2026-12-14T09:02:00Z" }] },
  ], "/Users/r");
  assert.deepEqual(rows.map((r) => [r.name, r.folder, r.prompt]), [["b.png", "~/shots", 0], ["a.png", "~", 0], ["c.png", "C:\\work", 1]]);
  assert.equal(rows[1].at, "2026-12-14T10:01:00Z");
  assert.deepEqual(picturesOf([{ at: "x" }], "/Users/r"), []);
});

test("prompts.py: the pictures each prompt's turn sent", { skip: !py && "needs python" }, () => {
  const d = mkdtempSync(join(tmpdir(), "lumiherd-pics-"));
  const t = join(d, "s.jsonl");
  const lines = [
    { type: "user", timestamp: "2026-12-14T10:00:00Z", message: { role: "user", content: "show me" } },
    { type: "user", timestamp: "2026-12-14T10:01:00Z", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "x", content: "2 files delivered to user." }] },
      toolUseResult: { attachments: [{ path: "/tmp/a.png", isImage: true }, { path: "/tmp/notes.md", isImage: false }] } },
    { type: "user", timestamp: "2026-12-14T10:02:00Z", isSidechain: true, message: { role: "user", content: [{ type: "tool_result", tool_use_id: "y", content: "1 file" }] },
      toolUseResult: { attachments: [{ path: "/tmp/sub.png", isImage: true }] } },
  ];
  writeFileSync(t, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  const got = JSON.parse(execFileSync(py, [join(dir, "prompts.py"), t], { encoding: "utf8" }));
  assert.deepEqual(got.prompts[0].pictures, [{ path: "/tmp/a.png", at: "2026-12-14T10:01:00Z" }]);
});

test("stage.py: a copy per picture, null for one it can't read", { skip: !py && "needs python" }, () => {
  const d = mkdtempSync(join(tmpdir(), "lumiherd-stage-"));
  const pic = join(d, "a.png"), into = join(d, "cache");
  writeFileSync(pic, "png");
  const run = () => JSON.parse(execFileSync(py, [join(dir, "stage.py"), into, pic, join(d, "gone.png")], { encoding: "utf8" }));
  const got = run();
  assert.match(got[pic], /^[0-9a-f]{16}\.png$/);
  assert.equal(got[join(d, "gone.png")], null);
  assert.deepEqual(run(), got);
  assert.deepEqual(readdirSync(into), [got[pic]]);
});

test("stage.py: a small PNG on macOS", { skip: (process.platform !== "darwin" || !py) && "macOS (sips)" }, () => {
  const into = join(mkdtempSync(join(tmpdir(), "lumiherd-stage-")), "cache");
  const pic = new URL("../lumiherd/imul/claude.png", import.meta.url).pathname;
  const name = JSON.parse(execFileSync(py, [join(dir, "stage.py"), into, pic], { encoding: "utf8" }))[pic];
  const size = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", join(into, name)], { encoding: "utf8" });
  const [w, h] = [/pixelWidth: (\d+)/, /pixelHeight: (\d+)/].map((r) => +r.exec(size)[1]);
  assert.match(name, /\.png$/);
  assert.ok(Math.max(w, h) <= 160, `${w}x${h}`);
});
