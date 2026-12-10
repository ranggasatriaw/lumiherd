// The actions bar's pure part: which buttons apply to a space's branch and
// project, and the command text each one types into the small shell (POSIX
// shells or PowerShell, which takes `;` between commands: Windows PowerShell 5
// has no `&&`). Also which terminal is a computer's small shell, what brings the
// panel-shell stack to it, and what a button asks on another machine.

const POSIX = new Set(["sh", "bash", "zsh", "fish", "dash", "ksh"]);

export function shellKind(name) {
  const n = (name ?? "").toLowerCase().replace(/\.exe$/, "");
  if (POSIX.has(n)) return "posix";
  if (n === "powershell" || n === "pwsh") return "powershell";
  return null;
}

export function quote(s, kind) {
  // PowerShell takes the typographic single quotes (U+2018 to U+201B) as quotes too.
  return kind === "powershell" ? `'${s.replace(/['\u2018-\u201b]/g, "$&$&")}'` : `'${s.replace(/'/g, "'\\''")}'`;
}

export function samePath(a, b, kind) {
  if (!a || !b) return false;
  const norm = (p) => {
    let s = kind === "powershell" ? p.replace(/\//g, "\\").toLowerCase() : p;
    return s.length > 1 ? s.replace(/[\\/]+$/, "") : s;
  };
  return norm(a) === norm(b);
}

// A name typed as one argument: bare when a shell reads it as it is, else quoted
// (a branch or script name can hold ; $ ' or spaces, and the line runs with Enter).
const arg = (s, kind) => (/^[\w./@+-]+$/.test(s) ? s : quote(s, kind));

const join = (kind) => (kind === "powershell" ? "; " : " && ");

export function withCd(cmd, folder, cwd, kind) {
  if (samePath(folder, cwd, kind)) return cmd;
  // -LiteralPath: PowerShell's cd reads [ ] in a folder name as a wildcard.
  const cd = kind === "powershell" ? `cd -LiteralPath ${quote(folder, kind)}` : `cd ${quote(folder, kind)}`;
  return cmd ? cd + join(kind) + cmd : cd;
}

// GitHub calls a PR BEHIND only where the base branch demands up-to-date branches;
// behind is the count of base commits it lacks, wherever that is.
const late = (pr) => pr.mergeStateStatus === "BEHIND" || pr.behind > 0;

// The folder a focused program works in: its terminal's, unless its agent says it is
// in a linked worktree (a Claude Code that entered one stays, as a process, where it
// started). Any other folder it names comes and goes with a shell command.
export function worksIn(cwd, said, linked) {
  return said && linked ? said : cwd;
}

// The block's height for what it shows: the git row (28px buttons), a row for
// each other PR (28px), the scripts' row (22px), a line of text (20px) each, 6px
// between and around, its 1px border.
export function barHeight({ top, scripts, notes = 0, prs = 0 }) {
  const rows = [...(top ? [28] : []), ...Array(prs).fill(28), ...(scripts ? [22] : []), ...Array(notes).fill(20)];
  if (!rows.length) rows.push(22);
  return rows.reduce((s, r) => s + r, 0) + 6 * (rows.length + 1) + 2;
}

// The branches checked out in a repo's other worktrees (git worktree list --porcelain).
export function worktreeBranches(porcelain, current) {
  return [...String(porcelain ?? "").matchAll(/^branch refs\/heads\/(.+?)\r?$/gm)].map((m) => m[1]).filter((b) => b !== current);
}

// s.others: the open PRs of branches in the repo's other worktrees. An agent often
// works in one without its terminal entering it, so this folder stays on the
// base branch: those PRs get an Update here (GitHub does it, from any checkout).
export function gitButtons(s, kind) {
  if (!s.branch) return [];
  const out = [];
  const onBase = s.branch === s.base;
  const pr = s.github ? s.pr : null;
  // With the repo named: the line is typed into a shell, and a PR's number alone
  // means whichever repo that shell is in should its cd fail (PowerShell 5 runs on).
  const update = (n) => `gh pr update-branch ${n}${/^[\w.-]+\/[\w.-]+$/.test(s.slug ?? "") ? ` --repo ${s.slug}` : ""}`;
  if (pr?.state === "OPEN" && late(pr))
    out.push({ id: "update", label: "Update branch", cmd: update(pr.number) });
  for (const o of (s.github ? s.others ?? [] : []).filter(late).slice(0, 3))
    out.push({ id: `update:${o.number}`, label: `Update #${o.number}`, cmd: update(o.number), tip: `${o.headRefName}, in another worktree, is behind ${o.baseRefName}` });
  if (s.upstream && s.behind > 0) out.push({ id: "pull", label: "Pull", cmd: "git pull" });
  const merged = pr?.state === "MERGED";
  if (!onBase && !s.upstream && !merged) out.push({ id: "push", label: "Push", cmd: `git push -u origin ${arg(s.branch, kind)}` });
  else if (s.upstream && s.ahead > 0 && !merged) out.push({ id: "push", label: "Push", cmd: "git push" });
  if (s.github && !onBase && (!pr || pr.state === "CLOSED")) out.push({ id: "create", label: "Create PR", cmd: "gh pr create --web" });
  if (!onBase && merged)
    out.push({ id: "cleanup", label: "Clean up", cmd: [`git switch ${arg(s.base, kind)}`, "git pull", `git branch -d ${arg(s.branch, kind)}`].join(join(kind)),
      confirm: true, tip: `Switch to ${s.base}, pull, delete this branch` });
  return out;
}

export function prStatus(pr) {
  if (!pr) return "";
  if (pr.state === "MERGED") return `#${pr.number} · merged`;
  if (pr.state === "CLOSED") return `#${pr.number} · closed`;
  if (pr.isDraft) return `#${pr.number} · draft`;
  if (late(pr)) return `#${pr.number} · behind ${pr.baseRefName}`;
  return `#${pr.number}`;
}

// What an open PR waits on, in words: its checks (GitHub's statusCheckRollup: check
// runs and commit statuses), its review, and its size. Null unless it's open.
export function prFacts(pr) {
  if (pr?.state !== "OPEN") return null;
  const runs = pr.statusCheckRollup ?? [];
  const failed = runs.filter((r) => /^(FAILURE|TIMED_OUT|CANCELLED|ACTION_REQUIRED|STARTUP_FAILURE|ERROR)$/.test(r.conclusion ?? r.state ?? "")).length;
  const running = runs.some((r) => (r.__typename === "CheckRun" ? r.status !== "COMPLETED" : /^(PENDING|EXPECTED)$/.test(r.state ?? "")));
  const checks = failed ? "failing" : running ? "running" : runs.length ? "passing" : null;
  return {
    checks,
    checksText: failed ? `${failed} ${failed === 1 ? "check" : "checks"} failing` : checks ? `checks ${checks}` : "",
    review: { APPROVED: "approved", CHANGES_REQUESTED: "changes requested", REVIEW_REQUIRED: "review required" }[pr.reviewDecision] ?? "",
    size: pr.additions != null || pr.deletions != null ? `+${pr.additions ?? 0} \u2212${pr.deletions ?? 0}` : "",
  };
}

// plain: scripts git holds without the execute bit, which ./x.sh can't run.
export function scriptButtons({ files = [], plain = [], npm = [], make = [] }, kind) {
  const ext = kind === "powershell" ? ".ps1" : ".sh";
  const run = (f) => (kind === "powershell" ? `powershell -NoProfile -ExecutionPolicy Bypass -File ${arg(f, kind) === f ? `.\\${f}` : quote(`.\\${f}`, kind)}` : plain.includes(f) ? `sh ${arg(f, kind)}` : `./${arg(f, kind)}`);
  return [
    ...files.filter((f) => !f.includes("/") && f.endsWith(ext)).sort().map((f) => ({ id: `file:${f}`, label: f, cmd: run(f) })),
    ...npm.map((n) => ({ id: `npm:${n}`, label: `npm:${n}`, cmd: `npm run ${arg(n, kind)}` })),
    ...make.map((n) => ({ id: `make:${n}`, label: `make:${n}`, cmd: `make ${arg(n, kind)}` })),
  ];
}

export function makeTargets(text) {
  const out = [];
  for (const line of (text ?? "").split("\n")) {
    const m = /^([A-Za-z0-9][\w.-]*):(?!=)/.exec(line);
    if (m && !out.includes(m[1])) out.push(m[1]);
  }
  return out;
}

// The branch PRs merge into: origin/HEAD when the clone recorded it, else
// origin/main or origin/master, whichever exists (main when both or neither).
export function defaultBranch(originHead, remotes) {
  if (originHead) return originHead.replace(/^origin\//, "");
  return !remotes.includes("origin/main") && remotes.includes("origin/master") ? "master" : "main";
}

const SHELL = "lumi-shell";

// machine: a machine's name, or none for this computer. A shell that exited
// without --rm stays listed as finished.
export function shellOf(terminals, machine) {
  return terminals.find((x) => x.name === SHELL && x.state !== "finished"
    && (machine ? x.address.startsWith(`${machine}/`) : !x.address.includes("/"))) ?? null;
}

// The folder a shell is in now, or null when Herdr can't tell (a button then types
// its cd first). A terminal's own cwd is where it started, so it doesn't count; its
// foreground process's (the shell itself, at a prompt) follows cd. PowerShell's
// doesn't: its location isn't its process's folder.
export function shellCwd(shell, kind) {
  return kind === "powershell" ? null : shell?.foreground?.cwd ?? null;
}

// What the small shell shows: this computer's shell by its name, as the layout
// ships it, or another machine's by its address.
export function shellTarget(shell) {
  return shell?.address.includes("/") ? shell.address : SHELL;
}

// The small shell is a stack (panel-shell) of two terminal blocks: this computer's
// shell, and another machine's. Two blocks, not one whose terminal changes: Herdr
// takes a terminal block out of the layout when its terminal ends, and this way
// that leaves this computer's shell showing.
const STACK = "panel-shell";
const HERE = "shell-here";
const THERE = "shell-there";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// What brings the stack in `tree` (layout()) to `want` (shellTarget): a click on one
// of its blocks ({ select }: layout.select's arguments), the other machine's block
// put on that shell first ({ point }), or nothing. A layout without the stack: nothing.
export function shellStep(tree, want) {
  const stack = find(tree, STACK);
  if (stack?.type !== "stack" || !find(stack, HERE)) return null;
  const there = find(stack, THERE);
  const shown = there && stack.active === THERE ? THERE : HERE;
  const select = (child) => (shown === child ? null : { select: { stack: STACK, child } });
  if (want === SHELL) return select(HERE);
  return there?.content?.terminal === want ? select(THERE) : { point: want };
}

// tried: the last step taken ({ step, at }). The same one again this soon didn't
// take (a file Herdr hasn't loaded yet, a write it refused): asking at every look
// only keeps the disk busy.
export function repeats(tried, step, now) {
  return Boolean(tried) && now - tried.at < 2000 && JSON.stringify(tried.step) === JSON.stringify(step);
}

// A layout file's text with the other machine's block on `terminal` (made like this
// computer's the first time), or null when there is nothing to write.
export function pointShell(text, terminal) {
  let tree = null;
  try { tree = JSON.parse(text); } catch {}
  const stack = find(tree, STACK);
  const here = find(stack, HERE);
  const there = find(stack, THERE);
  if (stack?.type !== "stack" || !here || there?.content?.terminal === terminal) return null;
  if (there) there.content = { terminal };
  else stack.children.push({ ...here, id: THERE, content: { terminal } });
  return `${JSON.stringify(tree, null, 2)}\n`;
}

// hc's arguments for a small shell on a machine: that machine's own shell, in its
// home. --rm: `exit` leaves nothing behind on a server. No --keep: a shell lost
// when the machine restarts stays gone until someone starts one again.
export function startShell(machine) {
  return ["run", "--on", machine, "--bg", "--no-notify", "--no-parent", "--rm", "--name", SHELL];
}

// What a failed hc call has to say (null when it worked): its own words, which come
// as {"error":{"kind","message"}} when it isn't run in a terminal. hidden (privacy
// mode): they can name a machine or a terminal, so only that it failed.
export function hcError(r, what, hidden) {
  if (r.code === 0) return null;
  const said = (r.stderr || r.stdout || "").trim();
  let error = null;
  try { error = JSON.parse(said).error; } catch {}
  return { kind: error?.kind ?? null, text: (!hidden && (error?.message ?? said.split("\n")[0])) || `${what} failed` };
}

// name: how the bar names the other machine (none on this computer). There every
// button asks first: the bar looks the same as here, and a server is no place for a
// misclick.
export function onMachine(buttons, name) {
  return name ? buttons.map((b) => ({ ...b, confirm: true, ask: `Run on ${name}?` })) : buttons;
}

// A press on a button that asks first. sure: the press it is armed by ({ id, key:
// the space it was pressed in, at }), if any. "wait": the second click of a double
// click comes too soon to be an answer.
export function answer(sure, id, key, now) {
  if (sure?.id !== id || sure.key !== key) return "arm";
  return now - sure.at < 500 ? "wait" : "run";
}
