import { test } from "node:test";
import assert from "node:assert/strict";
import { prUrlOf, slugOf, prLine, checksText, parseServers, serverFor, hidden, fit } from "../lumiherd/mods/lumify/facts.js";

const check = (conclusion, status = "COMPLETED") => ({ __typename: "CheckRun", status, conclusion });
const open = (more) => ({ state: "OPEN", isDraft: false, mergeStateStatus: "CLEAN", reviewDecision: "", statusCheckRollup: [], ...more });

test("prUrlOf: the last pull request a reply names, not issues or other links", () => {
  assert.equal(prUrlOf("[one](https://github.com/o/r/pull/1), https://x.dev, https://github.com/o/r/pull/2/files. https://github.com/o/r/issues/3"), "https://github.com/o/r/pull/2");
  assert.equal(prUrlOf("No link."), null);
  assert.equal(prUrlOf(null), null);
});

test("slugOf", () => {
  for (const u of ["https://github.com/o/r.git", "git@github.com:o/r.git", "git@github-work:o/r.git", "ssh://git@github.com/o/r"]) assert.equal(slugOf(u), "o/r", u);
  for (const u of [null, "", "git@gitlab.com:o/r.git"]) assert.equal(slugOf(u), null);
});

test("prLine: the worst thing first", () => {
  const label = (m) => prLine(open(m)).label;
  assert.equal(label({}), "Ready to merge");
  assert.equal(label({ statusCheckRollup: [check("FAILURE")], reviewDecision: "CHANGES_REQUESTED" }), "Checks failed");
  assert.equal(label({ reviewDecision: "CHANGES_REQUESTED" }), "Changes asked");
  assert.equal(label({ statusCheckRollup: [check(null, "IN_PROGRESS")] }), "Checks running");
  assert.equal(label({ mergeStateStatus: "DIRTY" }), "Conflicts");
  assert.equal(label({ mergeStateStatus: "BEHIND" }), "Behind");
  assert.equal(label({ reviewDecision: "REVIEW_REQUIRED", mergeStateStatus: "BLOCKED" }), "In review");
  assert.equal(label({ isDraft: true }), "Draft");
  assert.equal(label({ mergeStateStatus: "UNKNOWN" }), "Checking");
  assert.deepEqual(prLine({ state: "MERGED" }), { label: "Merged", tone: "plain", merged: true });
  assert.equal(prLine({ state: "CLOSED" }).label, "Closed");
});

test("checksText", () => {
  assert.equal(checksText(open({ statusCheckRollup: [check("SUCCESS")] })), "checks passed");
  assert.equal(checksText(open({ statusCheckRollup: [check("FAILURE"), check("TIMED_OUT")] })), "2 checks failed");
  assert.equal(checksText(open({ statusCheckRollup: [check("FAILURE")] })), "1 check failed");
  assert.equal(checksText(open({})), "");
});

test("serverFor: a dev program in the folder or below it, lowest port", () => {
  const s = parseServers("p1\ncnode\nn*:5173\nn*:3000\np2\ncpostgres\nn*:5432\np3\ncnode\nn*:4000\n", "p1\nn/w/shop/web\np2\nn/w/shop\np3\nn/w/shop2\n");
  assert.equal(serverFor("/w/shop", s), 3000);
  assert.equal(serverFor("/w/other", s), null);
  assert.equal(serverFor(null, s), null);
});

test("hidden: steady aliases, dots for text, nothing changed when off", () => {
  assert.equal(hidden("Fix login", "agent", false), "Fix login");
  assert.equal(hidden("Fix login", "agent", true), hidden("Fix login", "agent", true));
  assert.match(hidden("Fix login", "agent", true), /^Agent [A-Z]{2}$/);
  assert.equal(hidden("secret", "text", true), "•••••");
});

test("fit: as wide as the card, no taller than allowed, never enlarged", () => {
  assert.deepEqual(fit({ width: 1000, height: 500 }, 600, 460), { width: 600, height: 300 });
  assert.deepEqual(fit({ width: 750, height: 1000 }, 600, 460), { width: 345, height: 460 });
  assert.deepEqual(fit({ width: 100, height: 50 }, 600, 460), { width: 100, height: 50 });
  assert.deepEqual(fit({ width: null, height: null }, 600, 460), { width: 600, height: 460 });
});
