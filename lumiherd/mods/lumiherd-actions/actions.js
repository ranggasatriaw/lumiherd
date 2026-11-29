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
  return kind === "powershell" ? `'${s.replace(/'/g, "''")}'` : `'${s.replace(/'/g, "'\\''")}'`;
}

export function samePath(a, b, kind) {
  if (!a || !b) return false;
  const norm = (p) => {
    let s = kind === "powershell" ? p.replace(/\//g, "\\").toLowerCase() : p;
    return s.length > 1 ? s.replace(/[\\/]+$/, "") : s;
  };
  return norm(a) === norm(b);
}

const join = (kind) => (kind === "powershell" ? "; " : " && ");

export function withCd(cmd, folder, cwd, kind) {
  if (samePath(folder, cwd, kind)) return cmd;
  const cd = `cd ${quote(folder, kind)}`;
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
  if (!onBase && !s.upstream) out.push({ id: "push", label: "Push", cmd: `git push -u origin ${s.branch}` });
  else if (s.upstream && s.ahead > 0) out.push({ id: "push", label: "Push", cmd: "git push" });
  if (s.github && !onBase && (!pr || pr.state === "CLOSED")) out.push({ id: "create", label: "Create PR", cmd: "gh pr create --web" });
  if (!onBase && pr?.state === "MERGED")
    out.push({ id: "cleanup", label: "Clean up", cmd: [`git switch ${s.base}`, "git pull", `git branch -d ${s.branch}`].join(join(kind)),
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

export function scriptButtons({ files = [], npm = [], make = [] }, kind) {
  const ext = kind === "powershell" ? ".ps1" : ".sh";
  const run = (f) => (kind === "powershell" ? `powershell -NoProfile -ExecutionPolicy Bypass -File .\\${f}` : `./${f}`);
  return [
    ...files.filter((f) => !f.includes("/") && f.endsWith(ext)).sort().map((f) => ({ id: `file:${f}`, label: f, cmd: run(f) })),
    ...npm.map((n) => ({ id: `npm:${n}`, label: `npm:${n}`, cmd: `npm run ${n}` })),
    ...make.map((n) => ({ id: `make:${n}`, label: `make:${n}`, cmd: `make ${n}` })),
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
