import { test } from "node:test";
import assert from "node:assert/strict";
import { shellKind, quote, samePath, withCd, gitButtons, prStatus, scriptButtons, makeTargets, defaultBranch, shellOf, shellCwd, shellTarget, shellStep, repeats, pointShell, startShell, hcError, onMachine, answer, worksIn, worktreeBranches, barHeight, prFacts } from "../lumiherd/mods/lumiherd-actions/actions.js";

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

test("gitButtons: Update branch when the PR is behind its base, whatever GitHub's merge state says", () => {
  const pr = { number: 31, state: "OPEN", mergeStateStatus: "CLEAN", baseRefName: "main" };
  assert.deepEqual(gitButtons({ ...base, pr: { ...pr, behind: 3 } }, "posix").filter((b) => b.id === "update"),
    [{ id: "update", label: "Update branch", cmd: "gh pr update-branch 31" }]);
  assert.deepEqual(gitButtons({ ...base, pr: { ...pr, behind: 0 } }, "posix").filter((b) => b.id === "update"), []);
  assert.deepEqual(gitButtons({ ...base, pr: { ...pr, state: "MERGED", behind: 3 } }, "posix").filter((b) => b.id === "update"), []);
});

test("worksIn: an agent's own word for its folder counts only for a linked worktree", () => {
  assert.equal(worksIn("/code/app", "/code/app/.claude/worktrees/fix", true), "/code/app/.claude/worktrees/fix");
  assert.equal(worksIn("/code/app", "/code/other", false), "/code/app");
  assert.equal(worksIn("/code/app", null, false), "/code/app");
  assert.equal(worksIn(null, "/code/app-wt", true), "/code/app-wt");
});

test("prStatus", () => {
  assert.equal(prStatus({ number: 31, state: "OPEN", mergeStateStatus: "CLEAN", baseRefName: "main", behind: 2 }), "#31 · behind main");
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

const shells = [
  { address: "t4", name: "notes", state: "live" },
  { address: "t1s", name: "lumi-shell", state: "live" },
  { address: "hyperion/t2", name: "lumi-shell", state: "live" },
  { address: "vps/t9", name: "lumi-shell", state: "finished" },
];

test("shellOf: the small shell of a computer", () => {
  assert.equal(shellOf(shells, null).address, "t1s");
  assert.equal(shellOf(shells, "hyperion").address, "hyperion/t2");
  assert.equal(shellOf(shells, "hyper"), null);
  assert.equal(shellOf(shells, "vps"), null);
  assert.equal(shellOf([], null), null);
});

test("shellTarget: what the shell block shows", () => {
  assert.equal(shellTarget(null), "lumi-shell");
  assert.equal(shellTarget({ address: "t1s" }), "lumi-shell");
  assert.equal(shellTarget({ address: "hyperion/t2" }), "hyperion/t2");
});

const stackOf = (active, there) => ({ id: "root", cloned_from: { name: "main" }, children: [{ id: "panel", size: { px: 368 }, hidden: true, children: [
  { id: "actions", content: { mod: "lumiherd-actions" } },
  { id: "panel-shell", type: "stack", size: { px: 200 }, active, children: [
    { id: "shell-here", type: "block", content: { terminal: "lumi-shell" }, background: "background", radius: 10 },
    ...(there ? [{ id: "shell-there", type: "block", content: { terminal: there }, background: "background", radius: 10 }] : []),
  ] },
] }] });
const oldLayout = { id: "root", children: [{ id: "panel-shell", type: "block", content: { terminal: "lumi-shell" } }] };

test("shellStep: this computer's shell", () => {
  assert.equal(shellStep(stackOf("shell-here"), "lumi-shell"), null);
  assert.equal(shellStep(stackOf("shell-here", "vps/t9"), "lumi-shell"), null);
  assert.deepEqual(shellStep(stackOf("shell-there", "vps/t9"), "lumi-shell"), { select: { stack: "panel-shell", child: "shell-here" } });
});

test("shellStep: another machine's shell", () => {
  assert.deepEqual(shellStep(stackOf("shell-here"), "vps/t9"), { point: "vps/t9" });
  assert.deepEqual(shellStep(stackOf("shell-here", "old/t1"), "vps/t9"), { point: "vps/t9" });
  assert.deepEqual(shellStep(stackOf("shell-there", "old/t1"), "vps/t9"), { point: "vps/t9" });
  assert.deepEqual(shellStep(stackOf("shell-here", "vps/t9"), "vps/t9"), { select: { stack: "panel-shell", child: "shell-there" } });
  assert.equal(shellStep(stackOf("shell-there", "vps/t9"), "vps/t9"), null);
});

test("shellStep: a layout without the stack, or a block Herdr dropped", () => {
  assert.equal(shellStep(oldLayout, "vps/t9"), null);
  assert.equal(shellStep(null, "vps/t9"), null);
  assert.equal(shellStep(stackOf("shell-there"), "lumi-shell"), null);
});

test("repeats: the same step again so soon", () => {
  const tried = { step: { point: "vps/t9" }, at: 1000 };
  assert.equal(repeats(null, { point: "vps/t9" }, 1000), false);
  assert.equal(repeats(tried, { point: "vps/t9" }, 1300), true);
  assert.equal(repeats(tried, { point: "vps/t9" }, 3000), false);
  assert.equal(repeats(tried, { point: "hyperion/t2" }, 1300), false);
  assert.equal(repeats(tried, { select: { stack: "panel-shell", child: "shell-there" } }, 1300), false);
});

test("pointShell: the other machine's block, made like this computer's", () => {
  const next = pointShell(JSON.stringify(stackOf("shell-here")), "vps/t9");
  assert.deepEqual(JSON.parse(next), stackOf("shell-here", "vps/t9"));
  assert.deepEqual(JSON.parse(pointShell(next, "hyperion/t2")), stackOf("shell-here", "hyperion/t2"));
});

test("pointShell: nothing to write", () => {
  assert.equal(pointShell(JSON.stringify(stackOf("shell-here", "vps/t9")), "vps/t9"), null);
  assert.equal(pointShell(JSON.stringify(oldLayout), "vps/t9"), null);
  assert.equal(pointShell("{ broken", "vps/t9"), null);
  assert.equal(pointShell(null, "vps/t9"), null);
});

test("startShell: a shell on that machine, gone again when it exits", () => {
  assert.deepEqual(startShell("vps"), ["run", "--on", "vps", "--bg", "--no-notify", "--no-parent", "--rm", "--name", "lumi-shell"]);
});

test("hcError: what hc said went wrong", () => {
  const taken = { code: 1, stdout: "", stderr: '{"error":{"hint":"pick another name, or kill the one holding it","kind":"name_taken","message":"a live terminal is already named \\"lumi-shell\\""}}\n' };
  assert.equal(hcError({ code: 0, stdout: "{}", stderr: "" }, "hc run", false), null);
  assert.deepEqual(hcError(taken, "hc run", false), { kind: "name_taken", text: 'a live terminal is already named "lumi-shell"' });
  assert.deepEqual(hcError({ code: 255, stdout: "", stderr: "ssh: connect to host vps port 22: timed out\nmore" }, "hc run", false),
    { kind: null, text: "ssh: connect to host vps port 22: timed out" });
  assert.deepEqual(hcError({ code: 1, stdout: "", stderr: "" }, "hc send", false), { kind: null, text: "hc send failed" });
});

test("hcError: in privacy mode, only that it failed", () => {
  const gone = { code: 3, stdout: "", stderr: '{"error":{"kind":"not_found","message":"no terminal \\"vps/t9\\""}}' };
  assert.deepEqual(hcError(gone, "hc send", true), { kind: "not_found", text: "hc send failed" });
  assert.deepEqual(hcError({ code: 255, stdout: "", stderr: "ssh: connect to host vps" }, "hc run", true), { kind: null, text: "hc run failed" });
});

test("onMachine: on another machine a button asks before it runs", () => {
  const b = [{ id: "pull", label: "Pull", cmd: "git pull" }, { id: "cleanup", label: "Clean up", cmd: "git switch main", confirm: true, tip: "Switch" }];
  assert.deepEqual(onMachine(b, null), b);
  assert.deepEqual(onMachine(b, "vps"), [
    { id: "pull", label: "Pull", cmd: "git pull", confirm: true, ask: "Run on vps?" },
    { id: "cleanup", label: "Clean up", cmd: "git switch main", confirm: true, tip: "Switch", ask: "Run on vps?" },
  ]);
});

test("answer: a button that asks runs on a second, deliberate click", () => {
  assert.equal(answer(null, "pull", "space a", 1000), "arm");
  const sure = { id: "pull", key: "space a", at: 1000 };
  assert.equal(answer(sure, "pull", "space a", 1200), "wait");
  assert.equal(answer(sure, "pull", "space a", 1500), "run");
  assert.equal(answer(sure, "push", "space a", 1500), "arm");
  assert.equal(answer(sure, "pull", "space b", 1500), "arm");
});

test("shellCwd: where the shell is now, when Herdr can tell", () => {
  assert.equal(shellCwd({ cwd: "/home/u", foreground: { name: "bash", cwd: "/tmp" } }, "posix"), "/tmp");
  assert.equal(shellCwd({ cwd: "/home/u" }, "posix"), null);
  assert.equal(shellCwd({ cwd: "/home/u", foreground: null }, "posix"), null);
  assert.equal(shellCwd({ cwd: "C:\\Users\\x", foreground: { cwd: "C:\\Users\\x" } }, "powershell"), null);
  assert.equal(shellCwd(null, "posix"), null);
});

test("worktreeBranches: the branches in a repo's other worktrees", () => {
  const out = "worktree /r\nHEAD 53654d4\nbranch refs/heads/main\n\nworktree /r-rl2\nHEAD 08b0130\nbranch refs/heads/docs/ops-rl2\n\nworktree /r/.claude/worktrees/x\nHEAD ec6ff73\ndetached\n";
  assert.deepEqual(worktreeBranches(out, "main"), ["docs/ops-rl2"]);
  assert.deepEqual(worktreeBranches(out.replace(/\n/g, "\r\n"), "docs/ops-rl2"), ["main"]);
  assert.deepEqual(worktreeBranches(null, "main"), []);
});

test("gitButtons: Update for a PR behind its base in another worktree, while this folder is on another branch", () => {
  const others = [
    { number: 489, headRefName: "docs/ops-rl2", baseRefName: "main", mergeStateStatus: "BEHIND" },
    { number: 490, headRefName: "ops/log", baseRefName: "main", mergeStateStatus: "CLEAN", behind: 0 },
    { number: 491, headRefName: "feat/x", baseRefName: "main", mergeStateStatus: "BLOCKED", behind: 2 },
  ];
  const b = gitButtons({ branch: "main", base: "main", upstream: "origin/main", ahead: 0, behind: 0, github: true, pr: null, others }, "posix");
  assert.deepEqual(b, [
    { id: "update:489", label: "Update #489", cmd: "gh pr update-branch 489", tip: "docs/ops-rl2, in another worktree, is behind main" },
    { id: "update:491", label: "Update #491", cmd: "gh pr update-branch 491", tip: "feat/x, in another worktree, is behind main" },
  ]);
  assert.deepEqual(gitButtons({ branch: "main", base: "main", github: false, pr: null, others }, "posix"), []);
});

test("gitButtons: Update names the repo, so it can't reach another repo's PR of the same number", () => {
  const s = { ...base, slug: "o/r", pr: { number: 31, state: "OPEN", mergeStateStatus: "BEHIND", baseRefName: "main" },
    others: [{ number: 489, headRefName: "docs/x", baseRefName: "main", mergeStateStatus: "BEHIND" }] };
  assert.deepEqual(gitButtons(s, "posix").filter((b) => b.id.startsWith("update")).map((b) => b.cmd),
    ["gh pr update-branch 31 --repo o/r", "gh pr update-branch 489 --repo o/r"]);
});

test("barHeight: the block as tall as its rows", () => {
  assert.equal(barHeight({ top: true, scripts: true }), 70);
  assert.equal(barHeight({ top: true, scripts: false }), 42);
  assert.equal(barHeight({ top: false, scripts: true }), 36);
  assert.equal(barHeight({ top: true, scripts: true, notes: 1 }), 96);
  assert.equal(barHeight({ top: false, scripts: false, notes: 1 }), 34);
  assert.equal(barHeight({ top: false, scripts: false }), 36);
  assert.equal(barHeight({ top: true, scripts: true, prs: 2 }), 138);
  assert.equal(barHeight({ top: false, scripts: false, prs: 1 }), 42);
});

test("prFacts: the checks, the review and the size of an open PR", () => {
  const run = (status, conclusion) => ({ __typename: "CheckRun", status, conclusion });
  assert.deepEqual(prFacts({ state: "OPEN", statusCheckRollup: [run("COMPLETED", "SUCCESS"), run("COMPLETED", "SKIPPED")], reviewDecision: "APPROVED", additions: 52, deletions: 17 }),
    { checks: "passing", checksText: "checks passing", review: "approved", size: "+52 \u221217" });
  assert.equal(prFacts({ state: "OPEN", statusCheckRollup: [run("COMPLETED", "SUCCESS"), run("COMPLETED", "FAILURE"), run("IN_PROGRESS", null)] }).checksText, "1 check failing");
  assert.equal(prFacts({ state: "OPEN", statusCheckRollup: [run("COMPLETED", "SUCCESS"), run("QUEUED", null)] }).checksText, "checks running");
  assert.equal(prFacts({ state: "OPEN", statusCheckRollup: [{ __typename: "StatusContext", state: "ERROR" }, { __typename: "StatusContext", state: "FAILURE" }] }).checksText, "2 checks failing");
  assert.equal(prFacts({ state: "OPEN", statusCheckRollup: [{ __typename: "StatusContext", state: "PENDING" }] }).checks, "running");
  assert.deepEqual(prFacts({ state: "OPEN", statusCheckRollup: [], reviewDecision: "" }), { checks: null, checksText: "", review: "", size: "" });
  assert.equal(prFacts({ state: "OPEN", reviewDecision: "CHANGES_REQUESTED" }).review, "changes requested");
  assert.equal(prFacts({ state: "OPEN", reviewDecision: "REVIEW_REQUIRED" }).review, "review required");
});

test("prFacts: nothing for a PR that's merged or closed, or none", () => {
  assert.equal(prFacts({ state: "MERGED", statusCheckRollup: [] }), null);
  assert.equal(prFacts(null), null);
});
