import { test } from "node:test";
import assert from "node:assert/strict";
import { checkList, took, logTail, parsePatch, actionsOf, mergeMethod, previewUrl, fixText } from "../lumiherd/mods/lumify/pr-facts.js";
import { lumify, context } from "./fake/lumify.mjs";

const URL = "https://github.com/me/shop/pull/7";
const run = (name, conclusion, more = {}) => ({ __typename: "CheckRun", name, workflowName: "ci", status: conclusion ? "COMPLETED" : "IN_PROGRESS", conclusion: conclusion ?? "",
  startedAt: "2026-12-31T06:28:15Z", completedAt: conclusion ? "2026-12-31T06:30:03Z" : null, detailsUrl: "https://github.com/me/shop/actions/runs/52/job/163", ...more });
const PR = { number: 7, title: "Pay", url: URL, state: "OPEN", isDraft: false, mergeStateStatus: "CLEAN", reviewDecision: "", headRefOid: "abc", headRefName: "pay", baseRefName: "main", changedFiles: 1, statusCheckRollup: [run("test", "SUCCESS")], comments: [] };
const FAILED = { ...PR, mergeStateStatus: "UNSTABLE", statusCheckRollup: [run("lint", "SUCCESS"), run("test", "FAILURE")] };

test("checkList: failed first, then running, passed and skipped; a plain status counts too", () => {
  const list = checkList({ statusCheckRollup: [run("a", "SUCCESS"), run("b", "SKIPPED"), run("c"), run("d", "FAILURE"), { __typename: "StatusContext", context: "Vercel", state: "SUCCESS", targetUrl: "https://vercel.com/x" }] });
  assert.deepEqual(list.map((c) => [c.name, c.state]), [["d", "failed"], ["c", "running"], ["a", "passed"], ["Vercel", "passed"], ["b", "skipped"]]);
  assert.deepEqual([list[0].job, list[0].time, list[3].job, list[3].url], ["163", "1m 48s", null, "https://vercel.com/x"]);
});

test("checkList: a link that isn't a web page isn't one to open", () => {
  assert.equal(checkList({ statusCheckRollup: [run("a", "SUCCESS", { detailsUrl: "file:///etc/passwd" })] })[0].url, null);
});

test("took", () => assert.deepEqual([took(4000), took(108000), took(3720000), took(NaN)], ["4s", "1m 48s", "1h 2m", ""]));

test("logTail: the lines up to the last error, without gh's columns, times and colours", () => {
  const line = (t) => `test\tRun tests\t2026-12-31T06:30:03.1234567Z ${t}`;
  const log = [...Array.from({ length: 30 }, (_, i) => line(`step ${i}`)), line("\x1b[31mnot ok 3 - pays\x1b[0m"), line("##[error]Process completed with exit code 1."), line("Cleaning up")].join("\n");
  const tail = logTail(log, 3);
  assert.deepEqual(tail, ["step 29", "not ok 3 - pays", "Process completed with exit code 1."]);
  assert.deepEqual(logTail("", 3), []);
});

test("parsePatch: each line with its number in the old and the new file", () => {
  const { lines, more } = parsePatch("@@ -41,2 +41,2 @@ function pay() {\n same\n-old\n+new\n\\ No newline at end of file");
  assert.deepEqual(lines, [
    { kind: "hunk", no: null, text: "@@ -41,2 +41,2 @@ function pay() {" }, { kind: "same", no: 41, text: "same" },
    { kind: "del", no: 42, text: "old" }, { kind: "add", no: 42, text: "new" }]);
  assert.equal(more, 0);
});

test("parsePatch: a long one is cut and says how much is left", () => {
  const { lines, more } = parsePatch(`@@ -0,0 +1,9 @@\n${"+x\n".repeat(9).trimEnd()}`, 4);
  assert.deepEqual([lines.length, more], [4, 6]);
});

test("actionsOf: what fits the pull request's state", () => {
  const of = (pr, behind = 0) => actionsOf({ ...PR, ...pr }, behind);
  assert.deepEqual(of({}), ["merge"]);
  assert.deepEqual(of({}, 3), ["merge", "update"]);
  assert.deepEqual(of({ mergeStateStatus: "BEHIND" }, 3), ["update"]);
  assert.deepEqual(of(FAILED), ["fix"]);
  assert.deepEqual(of({ mergeStateStatus: "DIRTY" }, 3), ["fix"]);
  assert.deepEqual(of({ isDraft: true, mergeStateStatus: "DRAFT" }), ["ready"]);
  assert.deepEqual(of({ mergeStateStatus: "BLOCKED", reviewDecision: "REVIEW_REQUIRED" }), []);
  assert.deepEqual(of({ state: "MERGED" }, 3), []);
  assert.deepEqual(of({ mergeStateStatus: "UNKNOWN" }), []);
});

test("mergeMethod: the way you merge there, if the repo still allows it", () => {
  const all = { mergeCommitAllowed: true, squashMergeAllowed: true, rebaseMergeAllowed: true };
  assert.equal(mergeMethod({ ...all, viewerDefaultMergeMethod: "SQUASH" }).flag, "--squash");
  assert.equal(mergeMethod({ ...all, mergeCommitAllowed: false, viewerDefaultMergeMethod: "MERGE" }).flag, "--squash");
  assert.equal(mergeMethod(null), null);
});

test("previewUrl: the newest preview deployment, never production, else a hosting bot's comment", () => {
  const at = (environment, environment_url, state = "success") => ({ environment, environment_url, state });
  assert.equal(previewUrl([at("Production", "https://shop.com"), at("Preview", "https://a.vercel.app")], []), "https://a.vercel.app");
  assert.equal(previewUrl([at("Preview", "https://a.vercel.app", "failure"), at("Preview", "javascript:alert(1)")], []), null);
  const said = (login, body) => ({ author: { login }, body });
  assert.equal(previewUrl([], [said("cloudflare-workers-and-pages", "Preview: https://pay.shop.workers.dev | logs")]), "https://pay.shop.workers.dev");
  assert.equal(previewUrl([], [said("someone", "https://evil.workers.dev")]), null);
  assert.equal(previewUrl([], [said("vercel", "see https://vercel.com/docs")]), null);
});

test("fixText: names what failed, or the conflict, on one line each", () => {
  assert.match(fixText(FAILED), /pull\/7.*failing checks: test\./s);
  assert.match(fixText(FAILED), /gh run view --job 163 --repo me\/shop --log-failed/);
  assert.match(fixText({ ...PR, mergeStateStatus: "DIRTY" }), /conflicts with main/);
  assert.doesNotMatch(fixText({ ...FAILED, statusCheckRollup: [run("a\nrm", "FAILURE")] }), /a\nrm/);
});

// The card, with gh answering from `gh(args)`.
async function card(gh, state = {}) {
  const asked = [];
  const { H, PrCard } = await lumify("pr-card.js", { shared: { "lumify.pr": { url: URL } }, exec: (cmd, args) => {
    asked.push([cmd, ...args]);
    const out = cmd === "gh" ? gh(args) : null;
    return out === null || out === undefined ? { code: 1, stdout: "", stderr: "no" } : typeof out === "object" && "code" in out ? out : { code: 0, stdout: typeof out === "string" ? out : JSON.stringify(out), stderr: "" };
  }, ...state });
  const c = new PrCard(), ctx = context();
  ctx.cx.sleep = async () => {};
  return { H, c, ...ctx, asked, did: (verb) => asked.filter((a) => a[0] === "gh" && a[1] === "pr" && a[2] === verb).map((a) => a.slice(3)) };
}
const ALLOWED = { mergeCommitAllowed: true, squashMergeAllowed: true, rebaseMergeAllowed: true, viewerDefaultMergeMethod: "MERGE" };
const github = (pr, more = () => null) => (args) => more(args) ?? (args[0] === "pr" && args[1] === "view" ? pr() : args[0] === "repo" ? ALLOWED : args[1]?.includes("/compare/") ? "2" : args[1]?.includes("/deployments") ? "[]" : args[0] === "pr" ? "" : null);

test("merge: only after a second click, and only of the commit that was shown", async () => {
  const { c, cx, done, did } = await card(github(() => PR));
  await c.load(URL);
  c.merge(cx, 1000); await done();
  assert.deepEqual(did("merge"), []);
  c.merge(cx, 1200); await done();
  assert.deepEqual(did("merge"), [], "a double click isn't a second click");
  c.merge(cx, 3000); await done();
  assert.deepEqual(did("merge"), [[URL, "--merge", "--match-head-commit", "abc"]]);
});

test("merge: a first click is forgotten after a while", async () => {
  const { c, cx, done, did } = await card(github(() => PR));
  await c.load(URL);
  c.merge(cx, 1000); c.merge(cx, 60000); await done();
  assert.deepEqual(did("merge"), []);
});

test("merge: new commits or a failed check since then stop it", async () => {
  for (const now of [{ ...PR, headRefOid: "def" }, FAILED]) {
    let pr = PR;
    const { c, cx, done, did } = await card(github(() => pr));
    await c.load(URL);
    c.merge(cx, 1000); pr = now; c.merge(cx, 3000); await done();
    assert.deepEqual(did("merge"), []);
    assert.match(c.note, /changed/);
  }
});

test("merge: what GitHub says when it refuses is shown", async () => {
  const { c, cx, done } = await card(github(() => PR, (a) => (a[1] === "merge" ? { code: 1, stdout: "", stderr: "GraphQL: Base branch was modified.\nmore" } : null)));
  await c.load(URL);
  c.merge(cx, 1000); c.merge(cx, 3000); await done();
  assert.match(c.note, /Base branch was modified/);
});

test("merge: the first click for one pull request doesn't count for another", async () => {
  const other = URL.replace("7", "8");
  const { c, cx, done, did, H } = await card(github(() => PR));
  await c.load(URL);
  c.merge(cx, 1000);
  H.shared["lumify.pr"] = { url: other };
  await c.load(other);
  c.merge(cx, 3000); await done();
  assert.deepEqual(did("merge"), []);
});

test("update and ready ask gh for just that", async () => {
  const { c, cx, done, did } = await card(github(() => PR));
  await c.load(URL);
  c.act("update", cx); await done(); c.act("ready", cx); await done();
  assert.deepEqual([did("update-branch"), did("ready")], [[[URL]], [[URL]]]);
});

test("fix: goes to the agent on the pull request's branch", async () => {
  const H0 = { agents: [{ address: "t1", status: "done", app: "claude-code" }, { address: "t2", status: "done", app: "claude-code" }], hc: () => ({ code: 0, stdout: "", stderr: "" }) };
  const { H, c, cx, done } = await card(github(() => FAILED), H0);
  H.shared["lumify.agents"] = { t1: { folder: "/shop" }, t2: { folder: "/shop-pay" } };
  const gh = H.exec;
  H.exec = (cmd, args, o) => (cmd === "git" ? { code: 0, stdout: args[0] === "remote" ? "git@github.com:me/shop.git\n" : o.cwd === "/shop-pay" ? "pay\n" : "main\n", stderr: "" } : gh(cmd, args, o));
  await c.load(URL);
  c.act("fix", cx); await done();
  const sent = H.ran.filter(([cmd, a]) => cmd === "hc" && a[0] === "send").map(([, a]) => a);
  assert.deepEqual([sent.length, sent[0][1]], [1, "t2"]);
  assert.match(sent[0][3], /failing checks: test/);
});

test("fix: nobody on the branch is said, and nothing is sent", async () => {
  const { H, c, cx, done } = await card(github(() => FAILED));
  await c.load(URL);
  c.act("fix", cx); await done();
  assert.equal(H.ran.filter(([cmd]) => cmd === "hc").length, 0);
  assert.match(c.note, /No agent/);
});

test("files: read once per commit", async () => {
  let pr = PR;
  const file = JSON.stringify({ filename: "a.js", status: "modified", additions: 1, deletions: 0, patch: "@@ -1 +1 @@\n+x" });
  const { c, asked } = await card(github(() => pr, (a) => (a[1]?.includes("/files") ? `${file}\n${file}\n` : null)));
  const reads = () => asked.filter((a) => a[2]?.includes("/files")).length;
  await c.load(URL); await c.loadFiles(); await c.loadFiles();
  assert.deepEqual([c.files.list.length, reads()], [2, 1]);
  pr = { ...PR, headRefOid: "def" };
  await c.load(URL); await c.loadFiles();
  assert.equal(reads(), 2);
});

test("an answer for a pull request you already left isn't shown", async () => {
  const other = URL.replace("7", "8");
  let free;
  const { c, H } = await card(() => null);
  H.exec = (_c, args) => (args.includes(URL) ? new Promise((r) => { free = () => r({ code: 0, stdout: JSON.stringify(PR), stderr: "" }); }) : { code: 0, stdout: JSON.stringify({ ...PR, number: 8, url: other, state: "MERGED" }), stderr: "" });
  const slow = c.load(URL);
  await new Promise(setImmediate);
  H.shared["lumify.pr"] = { url: other };
  await c.load(other);
  free(); await slow;
  assert.equal(c.pr.number, 8);
});

test("gh signed out is said in words", async () => {
  const { c } = await card(() => ({ code: 4, stdout: "", stderr: "To get started with GitHub CLI, please run:  gh auth login" }));
  await c.load(URL);
  assert.match(c.error, /signed out/);
});
