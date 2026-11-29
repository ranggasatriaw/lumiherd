// The actions bar's pure part: which buttons apply to a space's branch and
// project, and the command text each one types into the small shell (POSIX
// shells or PowerShell, which takes `;` between commands: Windows PowerShell 5
// has no `&&`).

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

export function gitButtons(s, kind) {
  if (!s.branch) return [];
  const out = [];
  const onBase = s.branch === s.base;
  const pr = s.github ? s.pr : null;
  if (pr?.state === "OPEN" && pr.mergeStateStatus === "BEHIND")
    out.push({ id: "update", label: "Update branch", cmd: `gh pr update-branch ${pr.number}` });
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
  if (pr.mergeStateStatus === "BEHIND") return `#${pr.number} · behind ${pr.baseRefName}`;
  return `#${pr.number}`;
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
