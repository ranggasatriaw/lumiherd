// What the pull request card shows, worked out from what gh prints. No Herdr here, so
// tests/lumify-pr.test.mjs can run it.
import { prLine } from "./facts.js";

export const web = (url) => (/^https?:\/\//.test(url ?? "") ? url : null);
export function partsOf(url) {
  const m = /^https:\/\/github\.com\/([\w.-]+\/([\w.-]+))\/pull\/(\d+)$/.exec(url ?? "");
  return m && { slug: m[1], repo: m[2], number: Number(m[3]) };
}

export function took(ms) {
  if (!(ms >= 0)) return "";
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

const ORDER = ["failed", "running", "passed", "skipped"];
function stateOf(r) {
  if (r.__typename === "CheckRun" && r.status !== "COMPLETED") return "running";
  const said = r.conclusion || r.state || "";
  return /^(FAILURE|TIMED_OUT|CANCELLED|ACTION_REQUIRED|STARTUP_FAILURE|ERROR)$/.test(said) ? "failed" : /^(PENDING|EXPECTED)$/.test(said) ? "running" : /^(SKIPPED|NEUTRAL|STALE)$/.test(said) ? "skipped" : "passed";
}
export function checkList(pr) {
  return (pr?.statusCheckRollup ?? []).map((r) => {
    const url = web(r.detailsUrl ?? r.targetUrl), state = stateOf(r);
    return { name: r.name ?? r.context ?? "Check", group: r.workflowName || "", state, time: state === "running" ? "" : took(Date.parse(r.completedAt) - Date.parse(r.startedAt)), url, job: /\/actions\/runs\/\d+\/job\/(\d+)/.exec(url ?? "")?.[1] ?? null };
  }).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
}

// gh starts each line of a log with the job, the step and a time.
export function logTail(text, count = 14) {
  const lines = (text ?? "").split("\n").map((l) => l.replace(/^[^\t]*\t[^\t]*\t\ufeff?\S+ ?/, "").replace(/(\x1b|\^\[)\[[0-9;]*[A-Za-z]/g, "").trimEnd()).filter(Boolean);
  const end = lines.map((l) => l.startsWith("##[error]")).lastIndexOf(true);
  return lines.slice(0, end < 0 ? undefined : end + 1).slice(-count).map((l) => l.replace(/^##\[\w+\]/, "").slice(0, 400));
}

export function parsePatch(patch, max = 400) {
  const lines = [];
  let was = 0, now = 0;
  for (const l of (patch ?? "").split("\n")) {
    const at = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(l), text = l.slice(1);
    if (at) { was = Number(at[1]); now = Number(at[2]); lines.push({ kind: "hunk", no: null, text: l }); }
    else if (l[0] === "+") lines.push({ kind: "add", no: now++, text });
    else if (l[0] === "-") lines.push({ kind: "del", no: was++, text });
    else if (l[0] === " ") { lines.push({ kind: "same", no: now++, text }); was++; }
  }
  return { lines: lines.slice(0, max), more: Math.max(0, lines.length - max) };
}

// The buttons for a pull request in this state, the main one first.
export function actionsOf(pr, behind) {
  const { label, tone } = prLine(pr);
  if (pr.state !== "OPEN") return [];
  if (label === "Conflicts") return ["fix"];
  const main = label === "Checks failed" ? ["fix"] : label === "Draft" ? ["ready"] : tone === "good" ? ["merge"] : [];
  return behind > 0 || label === "Behind" ? [...main, "update"] : main;
}

const METHODS = {
  MERGE: { flag: "--merge", allowed: "mergeCommitAllowed", how: "with a merge commit" },
  SQUASH: { flag: "--squash", allowed: "squashMergeAllowed", how: "as one commit (squash)" },
  REBASE: { flag: "--rebase", allowed: "rebaseMergeAllowed", how: "by rebasing its commits" },
};
// GitHub's own button also starts with the way you merged there last.
export function mergeMethod(repo) {
  return [METHODS[repo?.viewerDefaultMergeMethod], ...Object.values(METHODS)].find((m) => m && repo?.[m.allowed]) ?? null;
}

// Only the hosts' own apps: on a public repo anyone can write a comment with a link.
const BOT = /^(vercel|netlify|cloudflare-workers-and-pages|cloudflare-pages)(\[bot\])?$/;
const SITE = /https:\/\/[\w-]+(?:\.[\w-]+)*\.(?:vercel\.app|netlify\.app|pages\.dev|workers\.dev)(?:\/[\w\-./]*)?/;
export function previewUrl(deployments, comments) {
  const made = deployments.find((d) => d.state === "success" && !/^prod/i.test(d.environment ?? "") && web(d.environment_url));
  if (made) return made.environment_url;
  return (comments ?? []).filter((c) => BOT.test(c.author?.login ?? "")).map((c) => SITE.exec(c.body ?? "")?.[0]).filter(Boolean).pop() ?? null;
}

// What an agent is asked when a pull request can't be merged as it is.
export function fixText(pr) {
  const { slug } = partsOf(pr.url) ?? {};
  if (pr.mergeStateStatus === "DIRTY" && !checkList(pr).some((c) => c.state === "failed")) {
    return `Pull request ${pr.url} has conflicts with ${pr.baseRefName}. Merge ${pr.baseRefName} into its branch, resolve the conflicts keeping both sides' intent, run the tests and push.`;
  }
  const failed = checkList(pr).filter((c) => c.state === "failed"), name = (c) => c.name.replace(/\s+/g, " ").slice(0, 80);
  const logs = failed.filter((c) => c.job).slice(0, 5).map((c) => `gh run view --job ${c.job} --repo ${slug} --log-failed`);
  return [`Pull request ${pr.url} has failing checks: ${failed.map(name).join(", ")}.`, logs.length ? `Read why with: ${logs.join(" ; ")}` : "", "Find the cause, fix it on its branch, run the tests and push. Don't skip or weaken a check to make it pass."].filter(Boolean).join("\n");
}
