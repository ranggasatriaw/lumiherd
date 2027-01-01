// A pull request in the big card, in place of the agent: its checks (why a failed one
// failed), its files with their changes, its preview page, and the button that fits its
// state: Merge, Update branch, Ask agent to fix or Mark as ready. Which one is shown is in
// shared "lumify.pr" (openPr in ui.js). Read while it shows: every 20 s while checks run,
// else each minute.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, settings, shared, setShared, window } from "herdr";
import { C, TONE, button, link, factsOf, nameOf, showing, textOf, isPrivate } from "./ui.js";
import { prLine, ghProblem } from "./facts.js";
import { actionsOf, checkList, fixText, logTail, parsePatch, partsOf, previewUrl } from "./pr-facts.js";
import { gh, readPr, readBehind, readMethod, readDeployments, readFiles, readLog, agentsOn } from "./pr-read.js";
import { sendTo } from "./send.js";

const LABEL = { merge: "Merge", update: "Update branch", fix: "Ask agent to fix", ready: "Mark as ready" };
const BUSY = { merge: "Merging…", update: "Updating…", fix: "Asking…", ready: "Marking…" };
const MARK = { failed: ["✕", "#ff8087"], running: ["●", C.blue], passed: ["✓", "#7fd69a"], skipped: ["–", C.faint] };
const LINE = { add: ["+", "#1d3a2a"], del: ["−", "#47222a"], same: [" ", null], hunk: ["", null] };
const MAX_FILES = 300, SURE_FOR = 20000;

export class PrCard {
  constructor() {
    this.methods = {};  // repo -> how it's merged
    this.forget(null);
  }

  forget(url) {
    Object.assign(this, { url, pr: null, error: null, note: null, behind: 0, on: [], deployments: [], files: null, logs: {}, tab: "checks", open: null, sure: null, doing: null, at: 0, moreAt: 0 });
  }

  init(cx) {
    cx.timer.every(1000, (cx) => {
      if (this.sure && Date.now() - this.sure.at > SURE_FOR) { this.sure = null; cx.notify(); }
      const url = shared("lumify.pr")?.url;
      if (!url || !window()?.visible || showing("pages") !== "board" || showing("agent-body") !== "pr") return;
      const wait = this.pr?.state !== "OPEN" && this.pr ? 300000 : checkList(this.pr).some((c) => c.state === "running") || this.pr?.mergeStateStatus === "UNKNOWN" ? 20000 : 60000;
      if (url !== this.url || Date.now() - this.at >= wait) this.start(cx, url);
    });
  }

  start(cx, url) {
    if (this.loading === url) return;
    cx.spawn(async (cx) => { await this.load(url, () => cx.notify()); cx.notify(); });
  }

  async load(url, drawn = () => {}) {
    if (this.url !== url) this.forget(url);
    this.loading = url;
    this.at = Date.now();
    try {
      const { pr, error } = await readPr(url);
      if (this.url !== url) return;
      this.error = error;
      if (!pr) return;
      const pushed = this.pr && this.pr.headRefOid !== pr.headRefOid, first = !this.pr;
      this.pr = pr;
      if (pushed) Object.assign(this, { files: null, logs: {}, sure: null });
      if (first && !pr.statusCheckRollup?.length) this.tab = "files";
      const { label, tone } = prLine(pr), { repo, number } = partsOf(url);
      if (shared("lumify.pr")?.url === url) setShared("lumify.pr", { url, title: pr.title, ref: `${repo} #${number}`, label, tone });
      drawn();
      if (this.tab === "files") await this.loadFiles();
      if (pr.state !== "OPEN" || (!first && !pushed && Date.now() - this.moreAt < 60000)) return;
      this.moreAt = Date.now();
      const { slug } = partsOf(url);
      const [behind, on, deployments, method] = await Promise.all([readBehind(pr), agentsOn(pr), readDeployments(pr), this.methods[slug] ?? readMethod(pr)]);
      this.methods[slug] = method;
      if (this.url === url) Object.assign(this, { behind, on: on.map((a) => a.address), deployments });
    } finally { if (this.loading === url) this.loading = null; }
  }

  async loadFiles() {
    const { pr, url } = this;
    if (!pr || (this.files?.of === pr.headRefOid && !this.files.error)) return;
    this.files = { of: pr.headRefOid, list: null, error: null };
    const read = await readFiles(pr);
    if (this.url === url && this.pr.headRefOid === pr.headRefOid) this.files = { of: pr.headRefOid, ...read };
  }

  async loadLog(job) {
    const { pr, url } = this;
    if (job in this.logs) return;
    this.logs[job] = null;
    const log = await readLog(pr, job), lines = logTail(log);
    if (this.url === url) this.logs[job] = lines.length ? lines : ["The log isn't there yet. GitHub gives it out once the whole run is done."];
  }

  // Merging takes two clicks, apart enough not to be one double click, for the same commit.
  merge(cx, now = Date.now()) {
    const { url, pr } = this, since = now - (this.sure?.at ?? 0);
    if (!pr || this.doing) return;
    if (this.sure?.of !== pr.headRefOid || since > SURE_FOR) { this.sure = { of: pr.headRefOid, at: now }; this.note = null; return cx.notify(); }
    if (since < 700) return;
    this.sure = null;
    this.work("merge", cx, async () => {
      const method = this.methods[partsOf(url).slug] ?? await readMethod(pr);
      if (!method) return "GitHub didn't say how this repo merges. Try again in a moment.";
      const fresh = (await readPr(url)).pr;
      if (!fresh) return "GitHub didn't answer, so nothing was merged.";
      if (fresh.headRefOid !== pr.headRefOid || !actionsOf(fresh, 0).includes("merge")) return "It changed in the meantime, so nothing was merged. Look again.";
      return this.run(["pr", "merge", url, method.flag, "--match-head-commit", pr.headRefOid], "Merged.");
    });
  }

  act(what, cx) {
    const { url, pr } = this;
    if (what === "merge") return this.merge(cx);
    if (!pr || this.doing) return;
    this.sure = null;
    this.work(what, cx, async () => {
      if (what === "update") return this.run(["pr", "update-branch", url], `Updated with ${pr.baseRefName}.`);
      if (what === "ready") return this.run(["pr", "ready", url], "Marked as ready for review.");
      const on = await agentsOn(pr), picked = on.find((a) => a.address === shared("lumify.selected")) ?? on.find((a) => a.status !== "blocked") ?? on[0];
      if (!picked) return "No agent is on its branch. Start one in that folder first.";
      return (await sendTo(picked.address, fixText(pr))) ?? `Asked ${nameOf(picked)}.`;
    });
  }

  async run(args, done) {
    const r = await gh(args);
    if (r?.code !== 0) return ghProblem(r, true);
    setShared("lumify.prsAsk", Date.now());
    return done;
  }

  work(what, cx, job) {
    const { url } = this;
    this.doing = what; this.note = null; cx.notify();
    cx.spawn(async (cx) => {
      const note = await job().catch((e) => String(e?.message ?? e));
      if (this.url === url) { this.doing = null; this.note = note; cx.notify(); await this.load(url); }
      cx.notify();
    });
  }

  preview() {
    const url = previewUrl(this.deployments, this.pr.comments);
    if (url) return url;
    const port = this.on.map((a) => factsOf(a).port).find(Boolean);
    return port ? `http://localhost:${port}` : null;
  }

  render(cx) {
    const url = shared("lumify.pr")?.url;
    if (url && this.url !== url) this.start(cx, url);
    const { pr } = this, root = v_flex().size_full().min_h(0).text_color(C.light);
    if (!pr || this.url !== url) return root.child(div().px(18).text_size(14).text_color(C.quiet).whitespace_normal().child(this.url === url && this.error ? this.error : "Asking GitHub…"));
    const checks = checkList(pr), counted = checks.filter((c) => c.state !== "skipped"), preview = pr.state === "OPEN" ? this.preview() : null;
    const tab = (key, label, onClick) => h_flex().id(`pr-tab-${key}`).flex_none().h(32).px(12).items_center().rounded(10).text_size(13).font_semibold().cursor_pointer()
      .bg(this.tab === key ? C.card : C.rail).text_color(this.tab === key ? C.ink : C.quiet).hover((s) => s.opacity(0.85)).on_click(onClick).child(label);
    const pick = (key) => (_e, cx) => { this.tab = key; this.open = null; cx.notify(); if (key === "files") cx.spawn(async (cx) => { await this.loadFiles(); cx.notify(); }); };
    return root
      .child(h_flex().flex_none().px(18).pb(10).gap(8).items_center().flex_wrap()
        .child(tab("checks", checks.length ? `Checks ${counted.filter((c) => c.state === "passed").length}/${counted.length}` : "Checks", pick("checks")))
        .child(tab("files", `Files ${pr.changedFiles ?? 0}`, pick("files")))
        .when(Boolean(preview), (el) => el.child(tab("preview", "Preview ↗", (_e, cx) => cx.open_url(preview))))
        .child(div().flex_1())
        .children(this.buttons(pr)))
      .when(Boolean(this.sure) && !this.doing, (el) => el.child(this.says(`Merges ${pr.headRefName && !isPrivate() ? pr.headRefName : "it"} into ${pr.baseRefName} ${this.methods[partsOf(url).slug]?.how ?? ""}. Click again to merge.`)))
      .when(Boolean(this.note || this.error), (el) => el.child(this.says(this.note || this.error)))
      .child(v_flex().id(`pr-scroll-${this.tab}`).flex_1().min_h(0).overflow_y_scrollbar().px(18).pb(14).gap(2).children(this.tab === "files" ? this.filesView(pr) : this.checksView(checks)));
  }

  says(text) { return div().flex_none().px(18).pb(10).whitespace_normal().text_size(13).text_color(C.amber).child(text); }

  buttons(pr) {
    if (this.doing) return [button("pr-doing", BUSY[this.doing], () => {}, { bg: C.rail, fg: C.quiet })];
    return actionsOf(pr, this.behind).reverse().map((what) => {
      const sure = what === "merge" && this.sure;
      const label = sure ? `Merge into ${pr.baseRefName}` : what === "update" && this.behind ? `Update branch (${this.behind} behind)` : LABEL[what];
      return what === "update" ? link("pr-update", label, (_e, cx) => this.act("update", cx)) : button(`pr-${what}`, label, (_e, cx) => this.act(what, cx), sure ? { bg: C.amber, fg: C.ink } : { bg: C.card, fg: C.ink });
    });
  }

  quiet(text) { return div().py(6).whitespace_normal().text_size(14).text_color(C.quiet).child(text); }

  checksView(checks) {
    if (!checks.length) return [this.quiet("No checks run on this pull request.")];
    return checks.map((c, i) => {
      const key = `${c.name}-${i}`, [mark, color] = MARK[c.state], logged = c.state === "failed" && c.job && !isPrivate(), open = logged && this.open === key;
      return v_flex().id(`check-${i}`).flex_none()
        .child(h_flex().id(`check-row-${i}`).px(8).py(7).gap(10).items_center().rounded(9).text_size(14).when(Boolean(logged || c.url), (el) => el.cursor_pointer().hover((s) => s.bg(C.rail)))
          .on_click((_e, cx) => {
            if (!logged) return c.url && cx.open_url(c.url);
            this.open = open ? null : key; cx.notify();
            if (!open) cx.spawn(async (cx) => { await this.loadLog(c.job); cx.notify(); });
          })
          .child(div().w(14).flex_none().text_color(color).child(mark))
          .child(div().flex_1().min_w(0).truncate().child(textOf(c.name)))
          .when(Boolean(c.group), (el) => el.child(div().flex_none().max_w(160).truncate().text_size(12.5).text_color(C.faint).child(textOf(c.group))))
          .child(div().flex_none().text_size(12.5).text_color(C.faint).child(c.state === "running" ? "running" : c.state === "skipped" ? "skipped" : c.time)))
        .when(Boolean(open), (el) => el.child(v_flex().ml(32).mb(8).gap(6)
          .child(this.code((this.logs[c.job] ?? ["Reading the log…"]).map((l) => div().whitespace_normal().child(l))))
          .when(Boolean(c.url), (el) => el.child(h_flex().child(link(`check-open-${i}`, "Open on GitHub", (_e, cx) => cx.open_url(c.url)))))));
    });
  }

  code(lines) {
    return v_flex().flex_none().p(10).rounded(10).bg("#0f0d12").font_family(settings().font_family).text_size(12).line_height("18px").text_color(C.quiet).children(lines);
  }

  filesView(pr) {
    const f = this.files;
    if (f?.error) return [this.quiet(f.error)];
    if (!f?.list) return [this.quiet("Reading the files…")];
    const more = f.list.length - MAX_FILES, dark = isPrivate();
    return [...f.list.slice(0, MAX_FILES).map((x, i) => {
      const open = !dark && this.open === x.filename, cut = x.filename.lastIndexOf("/") + 1;
      return v_flex().id(`file-${i}`).flex_none()
        .child(h_flex().id(`file-row-${i}`).px(8).py(7).gap(8).items_center().rounded(9).text_size(14).tooltip(dark ? "" : x.filename).cursor_pointer().hover((s) => s.bg(C.rail))
          .on_click((_e, cx) => { this.open = open ? null : x.filename; cx.notify(); })
          .child(div().w(14).flex_none().text_color(C.faint).child(open ? "▾" : "▸"))
          .child(h_flex().flex_1().min_w(0).gap(6).items_baseline()
            .child(div().flex_none().max_w(300).truncate().child(textOf(x.filename.slice(cut))))
            .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(C.faint).child(dark ? "" : x.filename.slice(0, cut))))
          .when(x.status !== "modified", (el) => el.child(div().flex_none().text_size(12.5).text_color(C.faint).child(x.status)))
          .child(div().flex_none().text_size(12.5).text_color(MARK.passed[1]).child(`+${x.additions}`))
          .child(div().flex_none().text_size(12.5).text_color(MARK.failed[1]).child(`−${x.deletions}`)))
        .when(open, (el) => el.child(this.diff(pr, x, i)));
    }), ...(more > 0 ? [link("files-more", `${more} more on GitHub`, (_e, cx) => cx.open_url(`${pr.url}/files`))] : [])];
  }

  diff(pr, x, i) {
    const { lines, more } = parsePatch(x.patch);
    const all = (label) => h_flex().child(link(`diff-all-${i}`, label, (_e, cx) => cx.open_url(`${pr.url}/files`)));
    if (!lines.length) return v_flex().ml(22).child(this.quiet("GitHub shows no changes here: a picture, a renamed file or one too long.")).child(all("Open on GitHub"));
    return v_flex().ml(22).mb(8).gap(4)
      .child(this.code(lines.map((l) => {
        const [sign, bg] = LINE[l.kind];
        return h_flex().items_start().when(Boolean(bg), (el) => el.bg(bg)).when(l.kind === "hunk", (el) => el.text_color(C.faint))
          .child(div().w(40).flex_none().text_color(C.idle).child(l.no === null ? "" : String(l.no))).child(div().w(14).flex_none().child(sign))
          .child(div().flex_1().min_w(0).whitespace_normal().child(l.text.replace(/\t/g, "  ") || " "));
      })))
      .when(more > 0, (el) => el.child(all(`${more} more lines on GitHub`)));
  }
}
