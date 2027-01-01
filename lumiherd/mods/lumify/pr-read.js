// What GitHub knows about one pull request, through gh on this computer, and which agents
// work on its branch (their folders' git, on their own computer).
import { exec, agents, machines } from "herdr";
import { PR_FIELDS, ghProblem, slugOf } from "./facts.js";
import { partsOf, mergeMethod } from "./pr-facts.js";
import { factsOf, machineOf } from "./ui.js";

const FIELDS = `${PR_FIELDS},headRefOid,headRefName,baseRefName,changedFiles,additions,deletions,comments`;
export const gh = (args) => exec("gh", args).catch(() => null);
const json = (text) => { try { return JSON.parse(text); } catch { return null; } };
const rows = (r) => (r?.code === 0 ? r.stdout.split("\n").filter(Boolean).map(json).filter(Boolean) : null);

export async function readPr(url) {
  const r = await gh(["pr", "view", url, "--json", FIELDS]), pr = r?.code === 0 ? json(r.stdout) : null;
  return pr ? { pr, error: null } : { pr: null, error: ghProblem(r) };
}

// A branch can lack its base's commits and still be ready to merge; only the comparison tells.
export async function readBehind(pr) {
  const r = await gh(["api", `repos/${partsOf(pr.url).slug}/compare/${encodeURIComponent(pr.baseRefName)}...${pr.headRefOid}?per_page=1`, "--jq", ".behind_by"]);
  return r?.code === 0 ? Number(r.stdout) || 0 : 0;
}

export async function readMethod(pr) {
  const r = await gh(["repo", "view", partsOf(pr.url).slug, "--json", "mergeCommitAllowed,squashMergeAllowed,rebaseMergeAllowed,viewerDefaultMergeMethod"]);
  return r?.code === 0 ? mergeMethod(json(r.stdout)) : null;
}

export async function readDeployments(pr) {
  const { slug } = partsOf(pr.url);
  const r = await gh(["api", `repos/${slug}/deployments?sha=${pr.headRefOid}&per_page=5`, "--jq", "[.[].id]"]);
  const ids = (r?.code === 0 && json(r.stdout)) || [];
  return (await Promise.all(ids.map((id) => gh(["api", `repos/${slug}/deployments/${id}/statuses?per_page=1`, "--jq", ".[] | {state, environment, environment_url}"])))).flatMap((x) => rows(x) ?? []);
}

export async function readFiles(pr) {
  const { slug, number } = partsOf(pr.url);
  const r = await gh(["api", `repos/${slug}/pulls/${number}/files?per_page=100`, "--paginate", "--jq", ".[] | {filename, status, additions, deletions, patch}"]);
  const list = rows(r);
  return list ? { list, error: null } : { list: [], error: ghProblem(r) };
}

export async function readLog(pr, job) {
  const r = await gh(["run", "view", "--job", job, "--repo", partsOf(pr.url).slug, "--log-failed"]);
  return r?.code === 0 ? r.stdout : null;
}

// The agents whose reply named this pull request or whose folder is on its branch.
export async function agentsOn(pr) {
  const ready = new Set(machines().filter((m) => m.layout === "ready").map((m) => m.name ?? "")), { slug } = partsOf(pr.url);
  const found = await Promise.all(agents().map(async (a) => {
    const f = factsOf(a.address), m = machineOf(a.address);
    if (f.pr?.url === pr.url) return a;
    if (!f.folder || !ready.has(m)) return null;
    const git = async (args) => { const r = await exec("git", args, { cwd: f.folder, ...(m ? { on: m } : {}) }).catch(() => null); return r?.code === 0 ? r.stdout.trim() : ""; };
    if (await git(["rev-parse", "--abbrev-ref", "HEAD"]) !== pr.headRefName) return null;
    return slugOf(await git(["remote", "get-url", "origin"]))?.toLowerCase() === slug.toLowerCase() ? a : null;
  }));
  return found.filter(Boolean);
}
