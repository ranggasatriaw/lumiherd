// Facts the cards show, worked out from what gh, git and lsof print, and the aliases of
// privacy mode. No Herdr here, so tests/lumify-facts.test.mjs can run it.

// Only the reply's own words: a tool can print any repo's pull requests.
export const prUrlOf = (reply) => (reply ?? "").match(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/g)?.pop() ?? null;

export const PR_FIELDS = "number,title,url,state,isDraft,mergeStateStatus,reviewDecision,statusCheckRollup";

// Why gh gave nothing (r: its result, null when it didn't run), or refused what it was told.
export function ghProblem(r, told = false) {
  if (!r) return "GitHub's command line tool, gh, didn't run. Is it installed?";
  if (/auth login|not logged/i.test(r.stderr ?? "")) return "gh is signed out. Run gh auth login in a terminal.";
  const said = (r.stderr ?? "").trim().split("\n")[0].replace(/^GraphQL: /, "").slice(0, 300);
  return told ? `GitHub didn't do it: ${said || "it gave no reason"}` : "GitHub didn't answer, so this may be out of date.";
}

// SSH aliases such as github-work stand for github.com (their real host is in ~/.ssh/config).
const REMOTE = /^(?:(?:https?|git|ssh):\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/|git@([^:/]+):)([^/]+\/[^/]+?)(?:\.git)?\/?$/;
export function slugOf(url) {
  const m = REMOTE.exec((url ?? "").trim());
  return m && /^(?:ssh\.)?github(?:\.com|-[\w.-]+)?$/i.test(m[1] ?? m[2]) ? m[3] : null;
}

function checksOf(pr) {
  const runs = pr?.statusCheckRollup ?? [];
  return {
    any: runs.length > 0,
    failed: runs.filter((r) => /^(FAILURE|TIMED_OUT|CANCELLED|ACTION_REQUIRED|STARTUP_FAILURE|ERROR)$/.test(r.conclusion || r.state || "")).length,
    running: runs.some((r) => (r.__typename === "CheckRun" ? r.status !== "COMPLETED" : /^(PENDING|EXPECTED)$/.test(r.state ?? ""))),
  };
}

export function checksText(pr) {
  const { any, failed, running } = checksOf(pr);
  return failed ? `${failed} ${failed === 1 ? "check" : "checks"} failed` : running ? "checks running" : any ? "checks passed" : "";
}

// A pull request's state in a few words, the thing that holds it up most first.
export function prLine(pr) {
  const is = (label, tone, merged = false) => ({ label, tone, merged });
  if (pr.state === "MERGED") return is("Merged", "plain", true);
  if (pr.state === "CLOSED") return is("Closed", "plain");
  const { failed, running } = checksOf(pr);
  if (failed) return is("Checks failed", "bad");
  if (pr.reviewDecision === "CHANGES_REQUESTED") return is("Changes asked", "bad");
  if (pr.mergeStateStatus === "DIRTY") return is("Conflicts", "bad");
  if (pr.isDraft) return is("Draft", "plain");
  if (running) return is("Checks running", "wait");
  if (pr.mergeStateStatus === "BEHIND") return is("Behind", "wait");
  if (pr.reviewDecision === "REVIEW_REQUIRED" || pr.mergeStateStatus === "BLOCKED") return is("In review", "wait");
  if (pr.mergeStateStatus === "UNKNOWN") return is("Checking", "wait");
  return is("Ready to merge", "good");
}

// lsof -Fpcn (each program's ports) and lsof -d cwd -Fpn (its folder), as the Servers panel reads them.
export function parseServers(ports, folders) {
  const by = new Map();
  let cur = null;
  for (const line of (ports ?? "").split("\n")) {
    const k = line[0], v = line.slice(1);
    if (k === "p") { cur = { pid: Number(v), name: "", cwd: null, ports: [] }; by.set(cur.pid, cur); }
    else if (k === "c" && cur) cur.name = v;
    else if (k === "n" && cur) { const p = Number(v.split(":").pop()); if (p && !cur.ports.includes(p)) cur.ports.push(p); }
  }
  let pid = null;
  for (const line of (folders ?? "").split("\n")) {
    if (line[0] === "p") pid = Number(line.slice(1));
    else if (line[0] === "n" && by.has(pid)) by.get(pid).cwd = line.slice(1);
  }
  return [...by.values()];
}

const DEV = /^(node|nodejs|bun|deno|python[\d.]*|ruby|php|java|go|air|uvicorn|gunicorn|flask|rails|puma|vite|next-server|esbuild|wrangler|workerd|hugo|caddy|nginx)$/i;
export function serverFor(folder, servers) {
  if (!folder) return null;
  const mine = servers.filter((s) => DEV.test(s.name) && s.cwd && (s.cwd === folder || s.cwd.startsWith(`${folder}/`)));
  const ports = mine.flatMap((s) => s.ports);
  return ports.length ? Math.min(...ports) : null;
}

// Privacy (shared "lumiherd.private"): a name becomes a steady alias, the same one
// Lumiherd's sidebar gives it but for the word; text becomes dots.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export function hidden(text, kind, on) {
  if (!on || text == null || text === "") return text ?? "";
  if (kind === "text") return "•••••";
  let h = 0;
  for (const c of String(text)) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `${kind === "agent" ? "Agent" : "Project"} ${LETTERS[h % LETTERS.length]}${LETTERS[Math.floor(h / LETTERS.length) % LETTERS.length]}`;
}

// A picture's box: as wide as there is room for, no taller than maxHeight, never enlarged.
export function fit({ width, height }, maxWidth, maxHeight) {
  if (!width || !height) return { width: maxWidth, height: maxHeight };
  const k = Math.min(1, maxWidth / width, maxHeight / height);
  return { width: Math.round(width * k), height: Math.round(height * k) };
}
