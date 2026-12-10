import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { linksOf } from "../lumiherd/mods/lumiherd-prompts/links.js";

const p = (links, at = "2026-12-10T10:00:00Z") => ({ at, done: at, links });

test("linksOf: once per link, the newest prompt's", () => {
  const rows = linksOf([p(["https://vite.dev/guide/"], "2026-12-10T10:00:00Z"), p(["https://vite.dev/guide", "https://example.com/docs"], "2026-12-10T09:00:00Z")]);
  assert.deepEqual(rows.map((r) => [r.url, r.prompt]), [["https://vite.dev/guide/", 0], ["https://example.com/docs", 1]]);
  assert.equal(rows[0].at, "2026-12-10T10:00:00Z");
});

test("linksOf: what a link is, and its words", () => {
  const [pr, issue, art, web] = linksOf([p([
    "https://github.com/ranggasatriaw/lumiherd/pull/51", "https://github.com/ranggasatriaw/lumiherd/issues/7",
    "https://claude.ai/artifacts/1b2c3d", "https://herdr.dev/mods/quaresc/links?tab=2",
  ])]);
  assert.deepEqual([pr.kind, pr.title, pr.where], ["pr", "PR #51", "ranggasatriaw/lumiherd"]);
  assert.deepEqual([issue.kind, issue.title, issue.where], ["issue", "Issue #7", "ranggasatriaw/lumiherd"]);
  assert.deepEqual([art.kind, art.title], ["artifact", "Artifact"]);
  assert.deepEqual([web.kind, web.title, web.where], ["web", "herdr.dev", "/mods/quaresc/links?tab=2"]);
});

test("linksOf: the session's own link, pages on the agent's machine and broken ones are left out", () => {
  assert.deepEqual(linksOf([p(["https://claude.ai/code/session_011abc", "http://", "not a link",
    "http://localhost:5173/", "http://127.0.0.1:3000/admin", "http://0.0.0.0:8000", "http://[::1]:4000/x"])]), []);
  assert.deepEqual(linksOf([{ at: "2026-12-10T10:00:00Z" }]), []);
});

const py = ["python3", "python"].find((c) => spawnSync(c, ["-c", "1"]).status === 0);
const script = new URL("../lumiherd/mods/lumiherd-prompts/prompts.py", import.meta.url).pathname;

test("prompts.py: a prompt's links, from the agent's words and from what its tools said", { skip: !py && "needs python" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "lumiherd-links-"));
  const file = join(dir, "t.jsonl");
  const say = (text) => ({ type: "assistant", timestamp: "2026-12-10T10:00:05Z", message: { id: "m1", content: [{ type: "text", text }] } });
  const result = (content) => ({ type: "user", timestamp: "2026-12-10T10:00:06Z", message: { content: [{ type: "tool_result", tool_use_id: "t1", content }] } });
  writeFileSync(file, [
    { type: "user", timestamp: "2026-12-10T10:00:00Z", message: { content: "start the dev server" } },
    say("Opened the PR (https://github.com/o/r/pull/9). See **https://example.com/guide**, and `http://localhost:8080/x`."),
    result("  VITE v6  ready\n  ➜  Local:   http://localhost:5173/\n  docs: https://vite.dev/config/\n  const api = 'http://localhost/api';"),
    result([{ type: "text", text: "Published: https://claude.ai/artifacts/abc123" }]),
    { type: "user", timestamp: "2026-12-10T10:01:00Z", message: { content: "thanks" } },
    say("Done."),
  ].map((e) => JSON.stringify(e)).join("\n") + "\n");
  const out = JSON.parse(execFileSync(py, [script, file], { encoding: "utf8" }));
  assert.deepEqual(out.prompts[0].links, ["https://github.com/o/r/pull/9", "https://example.com/guide", "http://localhost:8080/x",
    "https://claude.ai/artifacts/abc123"]);
  assert.deepEqual(out.prompts[1].links, []);
});
