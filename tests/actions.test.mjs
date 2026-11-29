import { test } from "node:test";
import assert from "node:assert/strict";
import { shellKind, quote, samePath, withCd, gitButtons, prStatus, scriptButtons, makeTargets, defaultBranch } from "../lumiherd/mods/lumiherd-actions/actions.js";

test("shellKind", () => {
  assert.equal(shellKind("zsh"), "posix");
  assert.equal(shellKind("bash"), "posix");
  assert.equal(shellKind("pwsh.exe"), "powershell");
  assert.equal(shellKind("PowerShell"), "powershell");
  assert.equal(shellKind("node"), null);
  assert.equal(shellKind(null), null);
});

test("quote", () => {
  assert.equal(quote("/a/it's", "posix"), "'/a/it'\\''s'");
  assert.equal(quote("C:\\it's", "powershell"), "'C:\\it''s'");
  assert.equal(quote("C:\\Rangga\u2019s", "powershell"), "'C:\\Rangga\u2019\u2019s'");
});

test("samePath", () => {
  assert.equal(samePath("C:\\Users\\X\\", "c:/users/x", "powershell"), true);
  assert.equal(samePath("/a/B", "/a/b", "posix"), false);
  assert.equal(samePath("/a/b/", "/a/b", "posix"), true);
  assert.equal(samePath("/a/b", null, "posix"), false);
});

test("withCd", () => {
  assert.equal(withCd("git pull", "/r", "/r", "posix"), "git pull");
  assert.equal(withCd("git pull", "/r", "/x", "posix"), "cd '/r' && git pull");
  assert.equal(withCd("git pull", "C:\\r", "C:\\x", "powershell"), "cd -LiteralPath 'C:\\r'; git pull");
  assert.equal(withCd("", "C:\\r", null, "powershell"), "cd -LiteralPath 'C:\\r'");
  assert.equal(withCd("", "C:\\a [x]", null, "powershell"), "cd -LiteralPath 'C:\\a [x]'");
});

const base = { branch: "feat/x", base: "main", upstream: "origin/feat/x", ahead: 0, behind: 0, github: true, pr: null };
const ids = (b) => b.map((x) => x.id);

test("gitButtons: PR behind", () => {
  const b = gitButtons({ ...base, pr: { number: 31, state: "OPEN", mergeStateStatus: "BEHIND", baseRefName: "main" } }, "posix");
  assert.deepEqual(b.find((x) => x.id === "update"), { id: "update", label: "Update branch", cmd: "gh pr update-branch 31" });
  assert.ok(!ids(b).includes("create"));
});

test("gitButtons: no upstream, pull and push", () => {
  const b = gitButtons({ ...base, upstream: null, ahead: 2 }, "posix");
  assert.equal(b.find((x) => x.id === "push").cmd, "git push -u origin feat/x");
  const c = gitButtons({ ...base, ahead: 1, behind: 3 }, "posix");
  assert.deepEqual(ids(c), ["pull", "push", "create"]);
  assert.equal(c.find((x) => x.id === "push").cmd, "git push");
  assert.equal(c.find((x) => x.id === "create").cmd, "gh pr create --web");
});

test("gitButtons: merged PR cleans up", () => {
  const pr = { number: 31, state: "MERGED", mergeStateStatus: "UNKNOWN", baseRefName: "main" };
  const b = gitButtons({ ...base, pr }, "posix");
  assert.deepEqual(b.find((x) => x.id === "cleanup"), { id: "cleanup", label: "Clean up", cmd: "git switch main && git pull && git branch -d feat/x", confirm: true, tip: "Switch to main, pull, delete this branch" });
  assert.equal(gitButtons({ ...base, pr }, "powershell").find((x) => x.id === "cleanup").cmd, "git switch main; git pull; git branch -d feat/x");
});

test("gitButtons: on the default branch, not GitHub", () => {
  assert.deepEqual(ids(gitButtons({ ...base, branch: "main", upstream: "origin/main" }, "posix")), []);
  const b = gitButtons({ ...base, github: false, pr: { number: 1, state: "OPEN", mergeStateStatus: "BEHIND", baseRefName: "main" } }, "posix");
  assert.deepEqual(ids(b), []);
  assert.deepEqual(ids(gitButtons({ ...base, branch: null }, "posix")), []);
});

test("prStatus", () => {
  assert.equal(prStatus(null), "");
  assert.equal(prStatus({ number: 31, state: "OPEN", mergeStateStatus: "BEHIND", baseRefName: "main" }), "#31 · behind main");
  assert.equal(prStatus({ number: 31, state: "MERGED" }), "#31 · merged");
  assert.equal(prStatus({ number: 31, state: "OPEN", isDraft: true }), "#31 · draft");
  assert.equal(prStatus({ number: 31, state: "OPEN", mergeStateStatus: "CLEAN" }), "#31");
});

test("scriptButtons", () => {
  const s = { files: ["pasang.sh", "pasang.ps1", "check.sh"], npm: ["test"], make: ["all"] };
  assert.deepEqual(scriptButtons(s, "posix").map((x) => x.label), ["check.sh", "pasang.sh", "npm:test", "make:all"]);
  const w = scriptButtons(s, "powershell");
  assert.deepEqual(w.map((x) => x.label), ["pasang.ps1", "npm:test", "make:all"]);
  assert.equal(w[0].cmd, "powershell -NoProfile -ExecutionPolicy Bypass -File .\\pasang.ps1");
  assert.equal(scriptButtons(s, "posix")[0].cmd, "./check.sh");
  assert.equal(w[1].cmd, "npm run test");
});

test("gitButtons: names a shell would read are quoted", () => {
  const b = gitButtons({ ...base, branch: "x;rm -rf ~", upstream: null }, "posix");
  assert.equal(b.find((x) => x.id === "push").cmd, "git push -u origin 'x;rm -rf ~'");
  const pr = { number: 2, state: "MERGED" };
  assert.equal(gitButtons({ ...base, branch: "it's", pr }, "powershell").find((x) => x.id === "cleanup").cmd, "git switch main; git pull; git branch -d 'it''s'");
});

test("gitButtons: no Push beside Clean up", () => {
  const pr = { number: 31, state: "MERGED" };
  assert.deepEqual(ids(gitButtons({ ...base, upstream: null, pr }, "posix")), ["cleanup"]);
});

test("scriptButtons: odd names quoted", () => {
  assert.equal(scriptButtons({ files: ["a b.sh"] }, "posix")[0].cmd, "./'a b.sh'");
  assert.equal(scriptButtons({ npm: ["x;y"] }, "posix")[0].cmd, "npm run 'x;y'");
});

test("makeTargets", () => {
  assert.deepEqual(makeTargets("all: x\n.PHONY: all\nVAR := 1\ntest:\nall:\n\tcmd: y\n"), ["all", "test"]);
  assert.deepEqual(makeTargets(""), []);
});

test("defaultBranch", () => {
  assert.equal(defaultBranch("origin/develop", ["origin/main"]), "develop");
  assert.equal(defaultBranch(null, ["origin/master"]), "master");
  assert.equal(defaultBranch(null, ["origin/main", "origin/master"]), "main");
  assert.equal(defaultBranch(null, []), "main");
});

test("scriptButtons: a script without +x runs through sh", () => {
  const b = scriptButtons({ files: ["a.sh", "b.sh"], plain: ["b.sh"] }, "posix");
  assert.deepEqual(b.map((x) => x.cmd), ["./a.sh", "sh b.sh"]);
});
