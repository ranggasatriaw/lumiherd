// Actions bar: buttons above the small shell (block "actions", between the side
// panel's panel-body stack and panel-shell). Each one types its command into
// lumi-shell on the shown space's computer, in the repo of the terminal last
// focused in that space (a worktree has its own branch and PR; an agent that
// entered one says so through the sidebar's lumiherd.folders), else the space's
// folder, so its output shows there and runs with that computer's own logins.
// The small shell (the panel-shell stack) follows the space: it shows that
// computer's lumi-shell, or this computer's while the other machine has none.
// Row 1: "cd here" while the shell is in another folder (always in PowerShell,
// whose folder Herdr can't tell), then Update branch / Pull / Push / Create PR /
// Clean up as they apply (actions.js): the larger buttons, the first git step
// filled (the one to take next). The branch's PR fills the rest of the row: its
// number and state (#31 · behind main), its title, its checks (a dot: green
// passing, amber running, red failing), its review and its size; a click shows it
// in the PRs panel (in the browser without one).
// Under it, a row like that for each open PR whose branch is in another worktree
// of the repo (three at most), with "Update #N" in front while it's behind its base.
// Last row: the repo's root *.sh (or *.ps1 in PowerShell), package.json scripts
// and Makefile targets, small and quiet. The block is as tall as its rows.
// A space on another machine: the machine's name leads row 1 and every button but
// "cd here" asks before it runs ("Run on <machine>?"). Without a lumi-shell there,
// "Start shell" starts one (only on a click); `exit` in it ends it.
// Data: spaces(), focused(), terminals() and machines() (the space, its folder and
// machine; the focused terminal's cwd; the shell's folder and program; whether
// the machine is connected); layout() and the layout's file (what the small shell shows);
// git on the space's machine; the PR from gh on this computer with --repo (gh over
// SSH on Windows can't read Credential Manager).

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, exec, hc, run, spaces, terminals, machines, focused, shared, layout, appHome, readTextFile, writeTextFile } from "herdr";
import { shellKind, samePath, withCd, gitButtons, prStatus, scriptButtons, makeTargets, defaultBranch, shellOf, shellCwd, shellTarget, shellStep, repeats, pointShell, startShell, hcError, onMachine, answer, worksIn, worktreeBranches, barHeight, prFacts } from "./actions.js";

const GITHUB = /^(?:(?:https?|git|ssh):\/\/(?:[^@/]+@)?([^/:]+)(?::[0-9]+)?\/|git@([^:/]+):)(.+?)(?:\.git)?\/?$/;

function githubSlug(url) {
  const m = GITHUB.exec((url ?? "").trim());
  let host = (m?.[1] ?? m?.[2] ?? "").toLowerCase();
  // SSH aliases such as github-work name the real host only in ~/.ssh/config.
  if (/^github(\.com)?-|^ssh\.github\.com$/.test(host)) host = "github.com";
  return host === "github.com" && m?.[3]?.split("/").length === 2 ? m[3] : null;
}

const keyOf = (w) => (w ? JSON.stringify([w.machine, w.folder]) : null);

const placeOf = (machine) => (machine ? (shared("lumiherd.private") ? "another machine" : machine) : null);

export default class Actions extends View {
  init(_props, cx) {
    this.key = null;
    this.git = null;
    this.pr = null;
    this.gitAt = 0;
    this.prAt = 0;
    this.sure = null;
    this.error = null;
    this.tried = null; // the last step follow() took, and when
    this.starting = new Set(); // machines a shell is being started on
    this.lastCwd = {}; // space id -> the terminal last focused in it, and its cwd
    this.repoOf = {}; // [machine, folder] -> { top: its repo's top folder ("" outside a repo), linked: a linked worktree }
    readTextFile(`${appHome()}/mods/branch-pr/mod.json`).then((text) => { this.prPanel = text != null; }).catch(() => {});
    cx.timer.every(1000, (cx) => this.tick(cx));
    cx.timer.every(300, (cx) => this.follow(cx));
    cx.timer.every(500, () => { if (this.want && this.want !== this.height) { this.height = this.want; run("layout.resize", { id: "actions", px: this.want }); } });
  }

  where() {
    const space = spaces().find((s) => s.active);
    if (!space) return null;
    const machine = space.machine ?? null;
    const shell = shellOf(terminals(), machine);
    const program = shell?.agent ?? shell?.program?.name ?? null;
    const f = focused();
    // f.pane: a pane of the space, not the small shell's block (focused() has no pane for a layout block).
    if (f?.space === space.id && f.pane && f.cwd) this.lastCwd[space.id] = { cwd: f.cwd, terminal: f.terminal };
    const last = this.lastCwd[space.id];
    const said = (last && shared("lumiherd.folders")?.[last.terminal]) || null;
    const cwd = worksIn(last?.cwd ?? null, said, Boolean(said && this.repoOf[JSON.stringify([machine, said])]?.linked));
    const repo = cwd ? this.repoOf[JSON.stringify([machine, cwd])]?.top : null;
    const kind = shellKind(program);
    return { space, machine, folder: repo || space.folder || null, cwd, said, shell, at: shellCwd(shell, kind), program, kind };
  }

  tick(cx) {
    const w = this.where();
    if (w?.cwd) this.findRepo(w.machine, w.cwd, cx);
    if (w?.said) this.findRepo(w.machine, w.said, cx);
    const key = keyOf(w);
    if (key !== this.key) {
      this.key = key;
      this.git = null;
      this.pr = null;
      this.others = [];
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

  // Brings the small shell to the shown space's shell (shellStep). The other
  // machine's block goes into the layout's file, written as an install writes it:
  // Herdr loads it and keeps the sizes the person set, which layout.set resets.
  follow(cx) {
    const step = shellStep(layout(), shellTarget(this.where()?.shell));
    const now = Date.now();
    if (!step || this.pointing || repeats(this.tried, step, now)) return;
    this.tried = { step, at: now };
    if (step.select) return run("layout.select", step.select);
    const name = shared("layout");
    if (!name) return;
    this.pointing = true;
    cx.spawn(async () => {
      try {
        const file = `${appHome()}/layouts/${name}.json`;
        const text = await readTextFile(file);
        const next = pointShell(text, step.point);
        // Refused when the file changed since it was read: a later look reads it again.
        if (next) await writeTextFile(file, next, text);
      } catch {} finally {
        this.pointing = false;
      }
    });
  }

  // Only from a click: the machine can be a production server.
  start(machine, cx) {
    if (this.starting.has(machine)) return;
    this.starting.add(machine);
    this.error = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await hc(startShell(machine)).catch((e) => ({ code: 1, stderr: String(e) }));
        const failed = hcError(r, "hc run", shared("lumiherd.private"));
        // name_taken: one runs there already, this computer just hadn't heard of it.
        if (failed && failed.kind !== "name_taken") {
          if (this.where()?.machine === machine) this.error = failed.text;
          return;
        }
        // The button stays taken until the shell is listed here: a second click
        // would only be told the name is taken.
        for (let i = 0; i < 20 && !shellOf(terminals(), machine); i++) await cx.sleep(250);
      } finally {
        this.starting.delete(machine);
        cx.notify();
      }
    });
  }

  // The repo a focused terminal is in, once per folder (worktrees come and go rarely).
  findRepo(machine, cwd, cx) {
    const k = JSON.stringify([machine, cwd]);
    if (k in this.repoOf || this.repoBusy) return;
    this.repoBusy = true;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("git", ["-C", cwd, "rev-parse", "--show-toplevel", "--absolute-git-dir"], { on: machine }).catch(() => null);
        if (!r) return; // git didn't run (the machine went away): asked again next tick
        const [top = "", dir = ""] = r.code === 0 ? r.stdout.trim().split("\n").map((l) => l.trim()) : [];
        // git answers C:/Users/… on Windows; the shell's cd and samePath expect the cwd's own separators.
        // A linked worktree's git dir sits under the main one's worktrees/.
        this.repoOf[k] = { top: top && cwd.includes("\\") ? top.replace(/\//g, "\\") : top, linked: /[\\/]worktrees[\\/][^\\/]+$/.test(dir) };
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
        if (head?.code !== 0) return this.setGit(key, { repo: false, why: !head ? `Can't run git on ${placeOf(w.machine) ?? "this computer"}`
          : /dubious ownership/.test(head.stderr ?? "") ? "git refuses this folder (another user owns it): git config --global --add safe.directory <folder>"
          : null }, cx);
        const branch = head.stdout.trim();
        const upstream = await git("rev-parse", "--abbrev-ref", "@{u}");
        const counts = upstream ? (await git("rev-list", "--left-right", "--count", "HEAD...@{u}"))?.split(/\s+/).map(Number) : null;
        const base = defaultBranch(await git("symbolic-ref", "--short", "refs/remotes/origin/HEAD"),
          ((await git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin/main", "refs/remotes/origin/master")) ?? "").split("\n"));
        const slug = githubSlug(await git("remote", "get-url", "origin"));
        const elsewhere = worktreeBranches(await git("worktree", "list", "--porcelain"), branch);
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
        this.setGit(key, { repo: true, branch: branch === "HEAD" ? null : branch, upstream, ahead: counts?.[0] ?? 0, behind: counts?.[1] ?? 0, base, slug, elsewhere, files, plain, npm, make }, cx);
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
    if (before?.branch !== git.branch) { this.pr = null; this.others = []; this.prAt = 0; }
    cx.notify();
  }

  readPr(key, cx) {
    const { slug, branch, elsewhere = [] } = this.git;
    this.prBusy = true;
    this.prAt = Date.now();
    cx.spawn(async (cx) => {
      try {
        const r = await exec("gh", ["pr", "list", "--repo", slug, "--head", branch, "--state", "all", "--limit", "1",
          "--json", "number,state,mergeStateStatus,baseRefName,isDraft,title,url,reviewDecision,statusCheckRollup,additions,deletions"]).catch(() => null);
        // A read for the branch before a switch (Clean up) mustn't land on the new one.
        if (key !== this.key || this.git?.branch !== branch || r?.code !== 0) return;
        let pr = null;
        try { pr = JSON.parse(r.stdout)[0] ?? null; } catch {}
        // Only what the bar reads: a check's times change with every run.
        const slim = (checks) => (checks ?? []).map((c) => ({ __typename: c.__typename, status: c.status, conclusion: c.conclusion, state: c.state }));
        if (pr) pr.statusCheckRollup = slim(pr.statusCheckRollup);
        if (pr?.state === "OPEN") {
          const c = await exec("gh", ["api", `repos/${slug}/compare/${encodeURIComponent(pr.baseRefName)}...${encodeURIComponent(branch)}`, "--jq", ".behind_by"]).catch(() => null);
          pr.behind = c?.code === 0 ? Number(c.stdout.trim()) || 0 : 0;
          if (key !== this.key || this.git?.branch !== branch) return;
        }
        const behind = async (base, head) => {
          const c = await exec("gh", ["api", `repos/${slug}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`, "--jq", ".behind_by"]).catch(() => null);
          return c?.code === 0 ? Number(c.stdout.trim()) || 0 : 0;
        };
        // The other worktrees' open PRs (the first few): each one's distance from its base.
        let others = [];
        if (elsewhere.length) {
          const all = await exec("gh", ["pr", "list", "--repo", slug, "--state", "open", "--limit", "50",
            "--json", "number,state,headRefName,baseRefName,mergeStateStatus,isDraft,title,url,reviewDecision,statusCheckRollup,additions,deletions"]).catch(() => null);
          try { others = all?.code === 0 ? JSON.parse(all.stdout).filter((o) => elsewhere.includes(o.headRefName)).slice(0, 3) : []; } catch {}
          for (const o of others) o.statusCheckRollup = slim(o.statusCheckRollup);
          for (const o of others) if (o.mergeStateStatus !== "BEHIND") o.behind = await behind(o.baseRefName, o.headRefName);
          if (key !== this.key || this.git?.branch !== branch) return;
        }
        if (JSON.stringify([pr, others]) === JSON.stringify([this.pr, this.others ?? []])) return;
        this.pr = pr;
        this.others = others;
        cx.notify();
      } finally {
        this.prBusy = false;
      }
    });
  }

  // What the bar offers for w, from git and PR state read for that same space only:
  // until tick() has caught up with a switch, the last space's state doesn't count.
  offer(w) {
    const fresh = keyOf(w) === this.key;
    const g = fresh && this.git?.repo ? this.git : null;
    const pr = fresh ? this.pr : null;
    const others = (fresh ? this.others ?? [] : []).map((o) => (shared("lumiherd.private") ? { ...o, headRefName: "A branch" } : o));
    const here = w.folder && !samePath(w.folder, w.at, w.kind)
      ? [{ id: "cd", label: "cd here", cmd: "", tip: shared("lumiherd.private") ? "Go to this space's folder" : `Go to ${w.folder}` }] : [];
    const place = placeOf(w.machine);
    return {
      fresh, g, here, place,
      git: g ? onMachine(gitButtons({ ...g, github: Boolean(g.slug), pr, others }, w.kind), place) : [],
      scripts: g ? onMachine(scriptButtons(g, w.kind), place) : [],
      status: g ? prStatus(pr) : "",
      pr: g ? pr : null,
      others: g ? others : [],
    };
  }

  // A click acts on the space and shell as they are now, not as they were drawn.
  press(id, drawn, cx) {
    const w = this.where();
    if (!w?.shell || !w.kind || keyOf(w) !== drawn) return cx.notify();
    const o = this.offer(w);
    const b = [...o.here, ...o.git, ...o.scripts].find((x) => x.id === id);
    if (!b) return cx.notify();
    const asked = b.confirm ? answer(this.sure, b.id, drawn, Date.now()) : "run";
    if (asked === "wait") return;
    if (asked === "arm") {
      const sure = this.sure = { id: b.id, key: drawn, at: Date.now() };
      cx.timer.after(4000, (cx) => { if (this.sure === sure) { this.sure = null; cx.notify(); } });
      return cx.notify();
    }
    this.sure = null;
    // A double click would type the command twice; hc send can also sit waiting on a
    // half-typed line, so the button stays taken until it returns (and 1.5s at least).
    if (this.sending) return;
    this.sending = b.id;
    const text = withCd(b.cmd, w.folder, w.at, w.kind);
    cx.spawn(async (cx) => {
      const started = Date.now();
      const r = await hc(["send", w.shell.address, text]).catch((e) => ({ code: 1, stderr: String(e) }));
      this.error = hcError(r, "hc send", shared("lumiherd.private"))?.text ?? null;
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
    const box = (...kids) => v_flex().id("lumiherd-actions").size_full().min_h(0).justify_center().gap(6).px(8).py(6)
      .rounded(10).bg(t.background).border_1().border_color(t.border).text_size(11.5).text_color(t.foreground).children(kids.filter(Boolean));
    const note = (text, color = t.dim) => div().h(20).flex_none().truncate().text_color(color).child(text);
    const pill = (id) => h_flex().id(id).flex_none().h(28).px(11).items_center().rounded(7).border_1().cursor_pointer().text_size(12.5).font_medium().hover((s) => s.bg(t.hover));
    if (!w?.shell) {
      this.want = barHeight({ top: Boolean(w?.machine), scripts: false, notes: (w?.machine ? 0 : 1) + (this.error ? 1 : 0) });
      if (!w?.machine) return box(note("No small shell on this computer"));
      const place = placeOf(w.machine);
      const up = machines().some((m) => m.name === w.machine && m.layout === "ready");
      return box(
        h_flex().h(28).flex_none().gap(8).items_center()
          .child(note(up ? `No small shell on ${place}` : `Waiting for ${place}`))
          .when(up, (el) => el.child(pill("act-start").border_color(t.border)
            .tooltip(`Starts a shell on ${place}; exit ends it`)
            .on_click((_e, cx) => { const now = this.where(); if (now?.machine && !now.shell) this.start(now.machine, cx); })
            .when(this.starting.has(w.machine), (el) => el.opacity(0.5))
            .child("Start shell"))),
        this.error && note(this.error, t.ansi1),
      );
    }
    if (!w.kind) { this.want = barHeight({ top: false, scripts: false, notes: 1 }); return box(note(`lumi-shell is running ${w.program ?? "a program"}`)); }
    // look: "main" (the next git step: filled), "git" (the row's others) or "script".
    const button = (b, look) => {
      const armed = answer(this.sure, b.id, drawn, 0) !== "arm";
      const busy = this.sending === b.id;
      const big = look !== "script", main = look === "main" && !armed;
      return h_flex().id(`act-${b.id}`).flex_none().h(big ? 28 : 22).px(big ? 11 : 8).items_center().rounded(big ? 7 : 6).border_1().cursor_pointer()
        .text_size(big ? 12.5 : 11.5).when(big, (el) => el.font_medium())
        .bg(main ? t.solid : big ? t.background : t.raised)
        .border_color(armed ? t.ansi1 : main ? t.solid : big ? t.border : t.raised)
        .text_color(armed ? t.ansi1 : main ? t.solid_foreground : big ? t.foreground : t.muted)
        .when(!main, (el) => el.hover((s) => s.bg(t.hover).text_color(armed ? t.ansi1 : t.foreground)))
        .tooltip(b.tip && b.cmd ? `${b.tip}: ${b.cmd}` : b.tip || b.cmd)
        .on_click((_e, cx) => this.press(b.id, drawn, cx))
        .when(busy, (el) => el.opacity(0.5))
        .child(armed ? b.ask ?? "Sure?" : b.label);
    };
    // The PR's state, tinted when it needs something.
    const chip = (text) => {
      const c = /behind/.test(text) ? t.ansi3 : /merged/.test(text) ? t.ansi5 : /closed/.test(text) ? t.ansi1 : null;
      return h_flex().flex_none().h(20).px(7).items_center().rounded(10).text_size(11).border_1()
        .border_color(c ?? t.border).text_color(c ?? t.muted).when(Boolean(c) && /^#[0-9a-f]{6}$/i.test(c), (el) => el.bg(c + "1f")).child(text);
    };
    // The PR across the rest of the row.
    const strip = (pr, text, id) => {
      const f = prFacts(pr), hidden = shared("lumiherd.private");
      const dot = { failing: t.ansi1, running: t.ansi3, passing: t.ansi2 }[f?.checks];
      const fact = (el) => h_flex().flex_none().gap(4).items_center().text_size(11).text_color(t.muted).children(el);
      return h_flex().id(id).flex_1().min_w(0).overflow_hidden().h(28).pl(2).pr(6).gap(8).items_center().rounded(7).cursor_pointer().hover((s) => s.bg(t.hover))
        .tooltip(pr?.title && !hidden ? `${pr.title}\nClick: show it in the PRs panel` : "Click: show it in the PRs panel")
        .on_click((_e, cx) => {
          if (!this.prPanel && pr?.url) return cx.open_url(pr.url);
          run("layout.select", { stack: "panel-body", child: "prs" });
          run("layout.show", { id: "panel" });
        })
        .child(chip(text))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(hidden ? "" : pr?.title ?? ""))
        .when(Boolean(dot), (el) => el.child(fact([div().size(7).rounded(4).bg(dot), f.checksText])))
        .when(Boolean(f?.review), (el) => el.child(fact([f.review]).text_color(f.review === "approved" ? t.ansi2 : f.review === "changes requested" ? t.ansi1 : t.muted)))
        .when(Boolean(f?.size), (el) => el.child(fact([f.size]).text_color(t.dim)));
    };
    const drawn = keyOf(w);
    const { fresh, g, here, git, scripts, status, place, pr, others } = this.offer(w);
    // The other worktrees' PRs have their Update on their own rows.
    const own = git.filter((b) => !b.id.startsWith("update:"));
    const top = [...here, ...own];
    const idle = !top.length && !status && !others.length && !scripts.length && !this.error && w.folder
      ? (g ? "Nothing to do here" : !fresh || !this.git ? "Reading git…" : this.git.why ?? "Not a git repository") : null;
    const hasTop = Boolean(place || top.length || status);
    this.want = barHeight({ top: hasTop, prs: others.length, scripts: scripts.length > 0, notes: (this.error ? 1 : 0) + (!place && idle ? 1 : 0) });
    return box(
      // The buttons keep their width; the PR takes what's left, its title giving
      // way first (a row that scrolls wouldn't shrink it).
      hasTop && h_flex().id("actions-top").h(28).flex_none().gap(6).items_center().overflow_hidden()
        .when(Boolean(place) || top.length > 0, (el) => el.child(h_flex().id("actions-git").flex_none().gap(6).items_center()
          .when(Boolean(place), (el) => el.child(h_flex().id("actions-machine").flex_none().h(28).px(9).items_center().rounded(7).bg(t.hover).text_size(12.5).font_medium().text_color(t.accent)
            .tooltip(`Buttons type into the shell on ${place}; all but cd here ask first`).child(place)))
          .when(here.length > 0, (el) => el.child(button(here[0], "git")))
          .children(own.map((b, i) => button(b, i === 0 ? "main" : "git")))))
        .when(Boolean(status), (el) => el.child(strip(pr, status, "actions-pr")))
        .when(Boolean(place && idle), (el) => el.child(div().flex_none().text_color(t.dim).child(idle))),
      ...others.map((o) => h_flex().id(`actions-other-${o.number}`).h(28).flex_none().gap(6).items_center().overflow_hidden()
        .when(git.some((b) => b.id === `update:${o.number}`), (el) => el.child(button(git.find((b) => b.id === `update:${o.number}`), "git")))
        .child(strip(o, prStatus(o), `actions-pr-${o.number}`))),
      scripts.length > 0 && h_flex().id("actions-scripts").h(22).flex_none().gap(5).items_center().overflow_x_scrollbar().children(scripts.map((b) => button(b, "script"))),
      this.error && note(this.error, t.ansi1),
      !place && idle && note(idle),
    );
  }
}
