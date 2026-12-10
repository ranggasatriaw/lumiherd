// Actions bar: buttons above the small shell (block "actions", between the side
// panel's panel-body stack and panel-shell). Each one types its command into
// lumi-shell on the shown space's computer, in the repo of the terminal last
// focused in that space (a worktree has its own branch and PR), else the space's
// folder, so its output shows there and runs with that computer's own logins.
// Row 1: "cd here" while the shell is in another folder, the branch's PR (#31 ·
// behind main), then Update branch / Pull / Push / Create PR / Clean up as they
// apply (actions.js), and Fix checks / Send review, which send the PR's failed
// checks or open review comments to the agent in that last focused terminal.
// Row 2: the repo's root *.sh (or *.ps1 in PowerShell), package.json scripts and
// Makefile targets.
// Data: spaces(), focused() and terminals() (the space, its folder and machine; the
// focused terminal's cwd; the shell's cwd and program); git on the space's machine; the PR, its checks and
// its unresolved review threads from gh on this computer with --repo (gh over SSH on Windows can't read Credential Manager).

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, exec, hc, spaces, terminals, agents, focused, shared } from "herdr";
import { shellKind, samePath, withCd, gitButtons, prStatus, scriptButtons, makeTargets, defaultBranch, failedChecks, agentButtons } from "./actions.js";

const GITHUB = /^(?:(?:https?|git|ssh):\/\/(?:[^@/]+@)?([^/:]+)(?::[0-9]+)?\/|git@([^:/]+):)(.+?)(?:\.git)?\/?$/;

function githubSlug(url) {
  const m = GITHUB.exec((url ?? "").trim());
  let host = (m?.[1] ?? m?.[2] ?? "").toLowerCase();
  // SSH aliases such as github-work name the real host only in ~/.ssh/config.
  if (/^github(\.com)?-|^ssh\.github\.com$/.test(host)) host = "github.com";
  return host === "github.com" && m?.[3]?.split("/").length === 2 ? m[3] : null;
}

const keyOf = (w) => (w ? JSON.stringify([w.machine, w.folder]) : null);

export default class Actions extends View {
  init(_props, cx) {
    this.key = null;
    this.git = null;
    this.pr = null;
    this.failed = [];
    this.review = [];
    this.gitAt = 0;
    this.prAt = 0;
    this.sure = null;
    this.error = null;
    this.lastCwd = {}; // space id -> the cwd of the terminal last focused in it
    this.lastTerm = {}; // space id -> that terminal's address
    this.repoOf = {}; // [machine, cwd] -> its repo's top folder, or "" outside a repo
    cx.timer.every(1000, (cx) => this.tick(cx));
  }

  where() {
    const space = spaces().find((s) => s.active);
    if (!space) return null;
    const machine = space.machine ?? null;
    const shell = terminals().find((x) => x.name === "lumi-shell" && (machine ? x.address.startsWith(`${machine}/`) : !x.address.includes("/")));
    const program = shell?.agent ?? shell?.program?.name ?? null;
    const f = focused();
    if (f?.space === space.id && f.terminal && f.terminal !== shell?.address && f.cwd) { this.lastCwd[space.id] = f.cwd; this.lastTerm[space.id] = f.terminal; }
    // agents(), not a terminal's program: that names shells too (zsh), and a prompt typed there would run.
    const agent = this.lastTerm[space.id] ? agents().find((a) => a.address === this.lastTerm[space.id]) ?? null : null;
    const cwd = this.lastCwd[space.id] ?? null;
    const repo = cwd ? this.repoOf[JSON.stringify([machine, cwd])] : null;
    return { space, machine, folder: repo || space.folder || null, cwd, shell, program, kind: shellKind(program), agent };
  }

  tick(cx) {
    const w = this.where();
    if (w?.cwd) this.findRepo(w.machine, w.cwd, cx);
    const key = keyOf(w);
    if (key !== this.key) {
      this.key = key;
      this.git = null;
      this.pr = null;
      this.gitAt = this.prAt = 0;
      this.sure = null;
      this.error = null;
      cx.notify();
    }
    if (!w?.folder) return;
    const now = Date.now();
    if (!this.gitBusy && now - this.gitAt > 15000) this.readGit(w, key, cx);
    if (!this.prBusy && this.git?.slug && this.git.branch && now - this.prAt > 60000) this.readPr(key, cx);
  }

  // The repo a focused terminal is in, once per folder (worktrees come and go rarely).
  findRepo(machine, cwd, cx) {
    const k = JSON.stringify([machine, cwd]);
    if (k in this.repoOf || this.repoBusy) return;
    this.repoBusy = true;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("git", ["-C", cwd, "rev-parse", "--show-toplevel"], { on: machine }).catch(() => null);
        if (!r) return; // git didn't run (the machine went away): asked again next tick
        const top = r.code === 0 ? r.stdout.trim() : "";
        // git answers C:/Users/… on Windows; the shell's cd and samePath expect the cwd's own separators.
        this.repoOf[k] = top && cwd.includes("\\") ? top.replace(/\//g, "\\") : top;
        if (top) cx.notify();
      } finally {
        this.repoBusy = false;
      }
    });
  }

  readGit(w, key, cx) {
    this.gitBusy = true;
    this.gitAt = Date.now();
    cx.spawn(async (cx) => {
      try {
        const git = async (...args) => {
          const r = await exec("git", ["-C", w.folder, ...args], { on: w.machine }).catch(() => null);
          return r?.code === 0 ? r.stdout.trim() : null;
        };
        const head = await exec("git", ["-C", w.folder, "rev-parse", "--abbrev-ref", "HEAD"], { on: w.machine }).catch(() => null);
        // A folder another user owns (one made from an elevated shell on Windows): git
        // refuses it until it's listed as safe, which is worth saying.
        if (head?.code !== 0) return this.setGit(key, { repo: false, why: !head ? `Can't run git on ${w.machine ?? "this computer"}`
          : /dubious ownership/.test(head.stderr ?? "") ? "git refuses this folder (another user owns it): git config --global --add safe.directory <folder>"
          : null }, cx);
        const branch = head.stdout.trim();
        const upstream = await git("rev-parse", "--abbrev-ref", "@{u}");
        const counts = upstream ? (await git("rev-list", "--left-right", "--count", "HEAD...@{u}"))?.split(/\s+/).map(Number) : null;
        const base = defaultBranch(await git("symbolic-ref", "--short", "refs/remotes/origin/HEAD"),
          ((await git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin/main", "refs/remotes/origin/master")) ?? "").split("\n"));
        const slug = githubSlug(await git("remote", "get-url", "origin"));
        // The worktree as it is: tracked files not deleted, plus new ones not ignored;
        // mode 100644 in the index means no execute bit.
        const which = ["--", ":(glob)*.sh", ":(glob)*.ps1", "package.json", "Makefile"];
        const lines = async (...args) => ((await git(...args)) ?? "").split("\n").filter(Boolean);
        const staged = (await lines("ls-files", "-s", ...which)).map((l) => /^(\d+) \S+ \d+\t(.+)$/.exec(l)).filter(Boolean);
        const gone = new Set(await lines("ls-files", "--deleted", ...which));
        const files = [...staged.map((m) => m[2]), ...(await lines("ls-files", "--others", "--exclude-standard", ...which))].filter((f) => !gone.has(f));
        const plain = staged.filter((m) => m[1] === "100644").map((m) => m[2]);
        const sep = w.folder.includes("\\") ? "\\" : "/";
        const read = async (name) => {
          const r = await hc(["file", "read", ...(w.machine ? ["--on", w.machine] : []), `${w.folder.replace(/[\\/]+$/, "")}${sep}${name}`]).catch(() => null);
          return r?.code === 0 ? r.stdout : null;
        };
        let npm = [];
        if (files.includes("package.json")) try { npm = Object.keys(JSON.parse((await read("package.json")) ?? "{}").scripts ?? {}); } catch {}
        const make = files.includes("Makefile") ? makeTargets(await read("Makefile")) : [];
        this.setGit(key, { repo: true, branch: branch === "HEAD" ? null : branch, upstream, ahead: counts?.[0] ?? 0, behind: counts?.[1] ?? 0, base, slug, files, plain, npm, make }, cx);
      } finally {
        this.gitBusy = false;
      }
    });
  }

  setGit(key, git, cx) {
    if (key !== this.key) return;
    const before = this.git;
    if (JSON.stringify(git) === JSON.stringify(before)) return;
    this.git = git;
    if (before?.branch !== git.branch) { this.pr = null; this.failed = []; this.review = []; this.prAt = 0; }
    cx.notify();
  }

  readPr(key, cx) {
    const { slug, branch } = this.git;
    this.prBusy = true;
    this.prAt = Date.now();
    cx.spawn(async (cx) => {
      try {
        const r = await exec("gh", ["pr", "list", "--repo", slug, "--head", branch, "--state", "all", "--limit", "1",
          "--json", "number,state,mergeStateStatus,baseRefName,isDraft,statusCheckRollup"]).catch(() => null);
        // A read for the branch before a switch (Clean up) mustn't land on the new one.
        if (key !== this.key || this.git?.branch !== branch || r?.code !== 0) return;
        let pr = null;
        try { pr = JSON.parse(r.stdout)[0] ?? null; } catch {}
        const failed = pr?.state === "OPEN" ? failedChecks(pr.statusCheckRollup) : [];
        const review = pr?.state === "OPEN" ? await this.readReview(slug, pr.number) : [];
        if (key !== this.key || this.git?.branch !== branch) return;
        if (pr) delete pr.statusCheckRollup;
        if (JSON.stringify([pr, failed, review]) === JSON.stringify([this.pr, this.failed, this.review])) return;
        this.pr = pr;
        this.failed = failed;
        this.review = review;
        cx.notify();
      } finally {
        this.prBusy = false;
      }
    });
  }

  // Review comments still to address: the first comment of each unresolved thread
  // (not outdated) and each reviewer's latest review when it asks for changes.
  async readReview(slug, number) {
    const [owner, name] = slug.split("/");
    const query = "query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){"
      + "reviewThreads(first:50){nodes{isResolved isOutdated path line comments(first:1){nodes{author{login} body}}}} "
      + "latestReviews(first:20){nodes{state author{login} body}}}}}";
    const r = await exec("gh", ["api", "graphql", "-f", `query=${query}`, "-f", `o=${owner}`, "-f", `r=${name}`, "-F", `n=${number}`]).catch(() => null);
    if (r?.code !== 0) return [];
    try {
      const p = JSON.parse(r.stdout).data.repository.pullRequest;
      const threads = p.reviewThreads.nodes.filter((x) => !x.isResolved && !x.isOutdated && x.comments.nodes[0])
        .map((x) => ({ author: x.comments.nodes[0].author?.login ?? "someone", path: x.path, line: x.line, body: x.comments.nodes[0].body }));
      const reviews = p.latestReviews.nodes.filter((x) => x.state === "CHANGES_REQUESTED" && x.body?.trim()).map((x) => ({ author: x.author?.login ?? "someone", path: null, line: null, body: x.body }));
      return [...reviews, ...threads];
    } catch { return []; }
  }

  // What the bar offers for w, from git and PR state read for that same space only:
  // until tick() has caught up with a switch, the last space's state doesn't count.
  offer(w) {
    const fresh = keyOf(w) === this.key;
    const g = fresh && this.git?.repo ? this.git : null;
    const pr = fresh ? this.pr : null;
    const here = w.folder && !samePath(w.folder, w.shell.cwd, w.kind)
      ? [{ id: "cd", label: "cd here", cmd: "", tip: shared("lumiherd.private") ? "Go to this space's folder" : `Go to ${w.folder}` }] : [];
    return {
      fresh, g, here,
      git: g ? gitButtons({ ...g, github: Boolean(g.slug), pr }, w.kind) : [],
      scripts: g ? scriptButtons(g, w.kind) : [],
      status: g ? prStatus(pr) : "",
      agent: g && w.agent && fresh ? agentButtons(pr, this.failed, this.review) : [],
    };
  }

  // A click acts on the space and shell as they are now, not as they were drawn.
  press(id, drawn, cx) {
    const w = this.where();
    if (!w?.shell || !w.kind || keyOf(w) !== drawn) return cx.notify();
    const o = this.offer(w);
    const b = [...o.here, ...o.git, ...o.agent, ...o.scripts].find((x) => x.id === id);
    if (!b) return cx.notify();
    if (b.confirm && this.sure !== b.id) {
      this.sure = b.id;
      cx.timer.after(4000, (cx) => { if (this.sure === b.id) { this.sure = null; cx.notify(); } });
      return cx.notify();
    }
    this.sure = null;
    // A double click would type the command twice; hc send can also sit waiting on a
    // half-typed line, so the button stays taken until it returns (and 1.5s at least).
    // A prompt goes to the agent; hc send waits for a draft you're typing and refuses
    // while the agent is asking you something.
    const [to, text] = b.send ? [w.agent?.address, b.cmd] : [w.shell.address, withCd(b.cmd, w.folder, w.shell.cwd, w.kind)];
    if (!to || this.sending) return cx.notify();
    this.sending = b.id;
    cx.spawn(async (cx) => {
      const started = Date.now();
      const r = await hc(["send", to, text]).catch((e) => ({ code: 1, stderr: String(e) }));
      this.error = r.code === 0 ? null : (r.stderr || r.stdout || "hc send failed").trim().split("\n")[0];
      // Look again soon: the command may have pulled, pushed or merged.
      this.gitAt = Date.now() - 12000;
      this.prAt = Date.now() - 57000;
      cx.notify();
      await cx.sleep(Math.max(0, 1500 - (Date.now() - started)));
      this.sending = null;
      cx.notify();
    });
  }

  render(cx) {
    const t = theme();
    const w = this.where();
    const box = (...kids) => v_flex().id("lumiherd-actions").size_full().min_h(0).justify_center().gap(4).px(8).py(4)
      .rounded(10).bg(t.background).border_1().border_color(t.border).text_size(11.5).text_color(t.foreground).children(kids.filter(Boolean));
    const note = (text, color = t.dim) => div().truncate().text_color(color).child(text);
    if (!w?.shell) return box(note("No small shell on this computer"));
    if (!w.kind) return box(note(`lumi-shell is running ${w.program ?? "a program"}`));
    const button = (b) => {
      const armed = this.sure === b.id;
      const busy = this.sending === b.id;
      return h_flex().id(`act-${b.id}`).flex_none().h(22).px(8).items_center().rounded(6).border_1().cursor_pointer()
        .border_color(armed ? t.ansi1 : t.border).text_color(armed ? t.ansi1 : t.foreground)
        .hover((s) => s.bg(t.hover))
        .tooltip(b.send && shared("lumiherd.private") ? b.tip : b.tip && b.cmd ? `${b.tip}: ${b.cmd}` : b.tip || b.cmd)
        .on_click((_e, cx) => this.press(b.id, drawn, cx))
        .when(busy, (el) => el.opacity(0.5))
        .child(armed ? "Sure?" : b.label);
    };
    const drawn = keyOf(w);
    const { fresh, g, here, git, scripts, status, agent } = this.offer(w);
    const top = [...here, ...agent, ...git];
    return box(
      (top.length || status) && h_flex().id("actions-top").gap(6).items_center().overflow_x_scrollbar()
        .when(here.length > 0, (el) => el.child(button(here[0])))
        .when(Boolean(status), (el) => el.child(div().flex_none().text_color(t.dim).child(status)))
        .children(top.slice(here.length).map(button)),
      scripts.length > 0 && h_flex().id("actions-scripts").gap(6).items_center().overflow_x_scrollbar().children(scripts.map(button)),
      this.error && note(this.error, t.ansi1),
      !top.length && !status && !scripts.length && !this.error && w.folder && note(g ? "Nothing to do here"
        : !fresh || !this.git ? "Reading git…" : this.git.why ?? "Not a git repository"),
    );
  }
}
