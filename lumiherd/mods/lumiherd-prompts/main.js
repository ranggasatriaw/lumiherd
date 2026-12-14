// The Timeline: your prompts in the agent you're in, the right panel's "Timeline"
// (a child of the panel-body stack, id "prompts"; the tab bar has its button,
// lumiherd-options turns both off). Newest first, on a line with a dot each: the
// prompt, when you sent it, how long the agent worked on it and when it finished
// (or that it's still working), the tokens it wrote (↓, as the CLI counts them:
// while it works, the CLI's own counter, read off its screen, since the transcript
// only gets a message's tokens once it's finished), the files it changed and
// the commands it ran, and the start of its reply. Click one, or ↑/↓ then Enter,
// to read the whole prompt and the reply (Markdown) here; Esc closes it.
// The header picks Prompts or Files: every file the agent changed (its file-editing
// calls, once each, newest first; files.js), with its folder and how long
// ago; a click (or Enter) opens the prompt that last changed it. Or Links: every
// link the agent gave (in its words, or a pull request or something on claude.ai
// in what its tools said; links.js), once each, newest first; a click (or Enter)
// opens it in the browser. Not pages on its own machine (localhost). Or Pictures:
// every picture the agent sent you (SendUserFile; pictures.js), newest first (60 at a
// time, "Show older" for more), as a thumbnail (stage.py makes a small copy in the
// Herdr home, where image() reads); a click
// (or Enter) shows it in roundup-preview's floating window. The sidebar's picture
// chip opens this view for its agent (shared "lumiherd.timeline": {agent, view, at}).
// Claude Code agents only: claude-info.py (Lumiherd's sidebar runs it; on its own, this
// mod's copy) says which conversation runs in each terminal, from Claude Code's own
// session files (~/.cache/lumiherd/agents/<terminal>.json); prompts.py reads it.
// Followed: the agent you're in, else the last one you were in.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, TextView, ScrollHandle } from "gpui-base";
import { theme, exec, home, appHome, focused, agents, panes, readTextFile, hc, shared, setShared, openOverlay } from "herdr";
import { filesOf, ago } from "./files.js";
import { linksOf } from "./links.js";
import { picturesOf } from "./pictures.js";

// Python 3 runs as "python3", else "python" (as on Windows): found once.
let PY = null;
const python = (args) => (PY ??= exec("python3", ["-c", "1"]).then((r) => (r?.code === 0 ? "python3" : "python"), () => "python"))
  .then((p) => exec(p, args));

// Cards drawn at once: a session with hundreds of prompts can't be drawn in one go
// ("interrupted"); older ones come in with "Show older".
const SHOWN = 100;
// The same for pictures, each with a thumbnail to make.
const PICTURES = 60;
const READER = () => `${appHome()}/mods/lumiherd-prompts/prompts.py`;
const THUMBS = "data/lumiherd-prompts";

// roundup-preview's floating window (its open-file.js: FLOAT and floatSpec), which a mod
// can't import: its record goes in first, so the window's copy finds the file it shows.
const FLOAT = "roundup-preview.float";
function showPicture(file) {
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  setShared(FLOAT, { file, on: null, token });
  const id = openOverlay({ kind: "window", key: "roundup-preview", mod: "roundup-preview", width: 0.6, height: 0.75, props: { file, on: null, float: token } });
  const f = shared(FLOAT);
  setShared(FLOAT, { ...(f?.token === token ? f : {}), file, on: null, token, id });
}
const pad = (n) => String(n).padStart(2, "0");

// "15:30" today, "yesterday 9:00", "mon 15:30", else the date.
function when(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const now = new Date(), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const diff = Math.round((day(now) - day(d)) / 86400000), hm = `${d.getHours()}:${pad(d.getMinutes())}`;
  if (diff === 0) return hm;
  if (diff === 1) return `yesterday ${hm}`;
  if (diff < 7) return `${["sun", "mon", "tue", "wed", "thu", "fri", "sat"][d.getDay()]} ${hm}`;
  return d.toLocaleDateString();
}
// Plain text from Markdown, on one line. Only its start is ever shown, and a long
// session redraws often: work on the first few thousand characters, remembered,
// or the render runs out of time ("interrupted").
const plainSeen = new Map();
const plain = (s) => {
  const key = (s ?? "").slice(0, 4000);
  let out = plainSeen.get(key);
  if (out === undefined) {
    out = toPlain(key);
    if (plainSeen.size > 500) plainSeen.clear();
    plainSeen.set(key, out);
  }
  return out;
};
const toPlain = (s) => s.replace(/```[\s\S]*?```/g, " ").replace(/\*\*|__|`|^#+\s*|^>\s*/gm, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();
// "45s", "5m 12s", "1h 3m".
function took(a, b) {
  const s = Math.max(0, Math.round((new Date(b) - new Date(a)) / 1000));
  if (isNaN(s)) return "";
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ""}`;
  return `${Math.floor(s / 3600)}h${Math.floor(s / 60) % 60 ? ` ${Math.floor(s / 60) % 60}m` : ""}`;
}
// "840", "12.3k", "1.2M".
const count = (n) => (n < 1000 ? String(n) : n < 1e6 ? `${(n / 1000).toFixed(n < 1e4 ? 1 : 0)}k` : `${(n / 1e6).toFixed(1)}M`);
const hhmm = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : `${d.getHours()}:${pad(d.getMinutes())}`; };
// The start of the reply to a prompt.
function summary(p) {
  // Its first sentence (two when the first is a word or two, like "Done.").
  const parts = plain(p.reply).split(/(?<=[.!?])\s/);
  const first = (parts[0]?.length < 25 && parts[1] ? `${parts[0]} ${parts[1]}` : parts[0]) ?? "";
  return first.length > 140 ? `${first.slice(0, 139)}…` : first;
}

export default class Prompts extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.agent = null; // the terminal followed
    this.transcript = null;
    this.size = null; // the transcript's size when last read
    this.prompts = [];
    this.open = null; // the index read in full
    this.at = 0; // the keyboard's row (newest first)
    this.view = "prompts"; // or "files", "links", "pictures"
    this.fileAt = 0; // the keyboard's row in Files
    this.linkAt = 0; // and in Links
    this.picAt = 0; // and in Pictures
    this.picShown = PICTURES;
    this.thumbs = {}; // picture path -> its copy in THUMBS (null: unreadable)
    this.asked = shared("lumiherd.timeline")?.at ?? 0; // the sidebar's last request, handled
    this.scroll = ScrollHandle.new(); // the cards', to bring a file's prompt into view
    this.note = "Open an agent to see its prompts";
    this.follow(cx);
    cx.timer.every(2000, (cx) => { this.follow(cx); if (agents().find((x) => x.address === this.agent)?.status === "working") this.readLive(cx); else this.live = null; });
  }

  // The agent you're in (else the last one), its transcript, re-read when it grows.
  follow(cx) {
    const f = focused();
    const here = f?.agent ?? (f?.terminal && agents().some((a) => a.address === f.terminal) ? f.terminal : null);
    if (here && here !== this.agent) { this.agent = here; this.transcript = null; this.size = null; this.open = null; this.at = 0; this.view = "prompts"; this.fileAt = 0; this.linkAt = 0; this.picAt = 0; this.picShown = PICTURES; this.shown = SHOWN; this.prompts = []; cx.notify(); }
    const ask = shared("lumiherd.timeline");
    if (ask?.at > this.asked) {
      this.asked = ask.at;
      if (ask.agent === this.agent && ask.view) { this.view = ask.view; this.picAt = 0; cx.notify(); }
    }
    if (!this.agent || this.busy) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try {
        let info = await readTextFile(`${home()}/.cache/lumiherd/agents/${this.agent}.json`).catch(() => null);
        // On its own (no sidebar keeps those files): run claude-info.py here.
        if (!info) {
          const own = `${appHome()}/mods/lumiherd-prompts/claude-info.py`;
          const r = await python(["-I", (await readTextFile(own).catch(() => null)) != null ? own : `${appHome()}/mods/lumiherd/claude-info.py`]).catch(() => null);
          try { info = JSON.stringify(JSON.parse(r?.stdout || "{}")[this.agent] ?? null); } catch {}
        }
        let path = null;
        try { path = info && JSON.parse(info)?.transcript; } catch {}
        // Without that file: Claude Code's folder for the agent's
        // working directory (the reader takes its newest conversation).
        const a = agents().find((x) => x.address === this.agent);
        const cwd = panes().find((p) => p.terminal === this.agent)?.cwd;
        const claude = a && (a.app === "claude-code" || a.program?.key === "claude" || /claude/i.test(a.program?.name ?? ""));
        if (!path && claude && cwd) path = `${home()}/.claude/projects/${cwd.replace(/[^A-Za-z0-9]/g, "-")}`;
        if (!path) { this.note = "The timeline shows Claude Code agents"; this.prompts = []; this.transcript = null; cx.notify(); return; }
        // Read only when it has grown (the reader checks its size).
        const r = await python(["-I", READER(), path, this.transcript && this.size != null ? `${this.transcript}\t${this.size}` : ""]).catch(() => null);
        let got = null;
        try { got = JSON.parse(r?.stdout ?? ""); } catch {}
        const list = got?.prompts;
        if (!Array.isArray(list)) return;
        this.prompts = list.reverse();
        this.context = got.context ?? 0;
        this.transcript = got.path ?? path;
        this.size = got.size ?? null;
        this.note = this.prompts.length ? "" : "No prompts yet";
        if (this.at >= this.prompts.length) this.at = 0;
        await this.stage();
        cx.notify();
      } finally {
        this.busy = false;
      }
    });
  }

  // Copies of the pictures not copied yet, for their thumbnails.
  async stage() {
    const want = picturesOf(this.prompts, null).slice(0, this.picShown).map((x) => x.path).filter((p) => !(p in this.thumbs));
    if (!want.length) return;
    const r = await python(["-I", `${appHome()}/mods/lumiherd-prompts/stage.py`, `${appHome()}/${THUMBS}`, ...want]).catch(() => null);
    try { Object.assign(this.thumbs, JSON.parse(r?.stdout ?? "")); } catch {}
  }

  // The working agent's own counter, from the bottom of its screen: Claude Code's
  // "(2m 5s · ↓ 11.4k tokens · …)". Null when it isn't showing.
  readLive(cx) {
    const at = this.agent;
    cx.spawn(async (cx) => {
      const r = await hc(["read", at]).catch(() => null);
      const lines = (r?.stdout ?? "").split("\n").filter((l) => /\(\s*(?:\d+h\s*)?(?:\d+m\s*)?\d+s\s*·\s*↓\s*[\d.]+k?\s*tokens/.test(l));
      const m = /\(\s*(?:(\d+)h\s*)?(?:(\d+)m\s*)?(\d+)s\s*·\s*↓\s*([\d.]+)(k?)\s*tokens/.exec(lines.pop() ?? "");
      this.live = at === this.agent && m ? { secs: (+(m[1] ?? 0)) * 3600 + (+(m[2] ?? 0)) * 60 + +m[3], tokens: Math.round(parseFloat(m[4]) * (m[5] ? 1000 : 1)) } : null;
      cx.notify();
    });
  }

  name() {
    const a = agents().find((x) => x.address === this.agent);
    return a?.tab_name || a?.program?.name || "";
  }

  render(cx) {
    const t = theme();
    const all = this.prompts, list = all.slice(0, this.shown ?? SHOWN);
    const working = agents().find((x) => x.address === this.agent)?.status === "working";
    const item = (p, i) => {
      const on = this.open === i, picked = this.at === i, live = i === 0 && working;
      const last = i === list.length - 1;
      // Plain words, joined by dots: done at, time worked, tokens, files, commands.
      const facts = [
        live ? "working" : p.done ? `done ${hhmm(p.done)}` : "",
        live && this.live ? took(0, this.live.secs * 1000) : p.done ? took(p.at, live ? new Date().toISOString() : p.done) : "",
        live && this.live ? `↓ ${count(this.live.tokens)} tokens` : p.tokens ? `↓ ${count(p.tokens)} tokens` : "",
        p.edits.length ? `${p.edits.length} file${p.edits.length > 1 ? "s" : ""}` : "",
        p.cmds ? `${p.cmds} command${p.cmds > 1 ? "s" : ""}` : "",
      ].filter(Boolean);
      // The line and its dot, then the card.
      return h_flex().id(`prompt-${i}`).items_stretch().gap(8).cursor_pointer()
        .on_click((_e, cx) => { this.at = i; this.open = on ? null : i; this.handle.focus(); cx.notify(); })
        .child(v_flex().w(14).flex_none().items_center()
          .child(div().w(2).h(14).bg(i === 0 ? t.background : t.border))
          .child(div().size(10).flex_none().rounded(5).border_2().border_color(live ? t.working : picked || on ? t.accent : t.border).bg(live ? t.working : t.background))
          .child(div().w(2).flex_1().bg(last ? t.background : t.border)))
        .child(v_flex().flex_1().min_w(0).my(4).px(10).py(7).gap(4).rounded(8)
          .bg(on || picked ? t.raised : t.background).border_1().border_color(on ? t.accent : picked ? t.border : t.background).hover((x) => x.bg(t.hover))
          .child(h_flex().gap(6).text_size(10.5).text_color(t.dim)
            .child(div().child(`#${all.length - i}`)).child(div().child(when(p.at))).child(div().flex_1()))
          .child(div().text_size(12.5).line_height("17px").text_color(t.foreground)
            .when(!on, (el) => el.truncate().child(plain(p.text))).when(on, (el) => el.whitespace_normal().child(p.text)))
          // Messages you sent while it worked on this one.
          .when(p.also?.length > 0 && !on, (el) => el.child(div().text_size(11).text_color(t.dim).truncate()
            .child(`+ ${p.also.length} more message${p.also.length > 1 ? "s" : ""}: ${p.also.map((m) => plain(m.text)).join(" · ")}`)))
          .when(p.also?.length > 0 && on, (el) => el.child(v_flex().gap(3).pl(8).border_l(2).border_color(t.border)
            .children(p.also.map((m) => h_flex().gap(6).items_start().text_size(12).line_height("16px")
              .child(div().flex_none().text_size(10.5).text_color(t.dim).pt(1).child(hhmm(m.at)))
              .child(div().flex_1().min_w(0).whitespace_normal().text_color(t.foreground).child(m.text))))))
          .when(facts.length > 0, (el) => el.child(div().text_size(11).text_color(t.dim).truncate()
            .when(live, (el) => el.child(h_flex().gap(0).child(div().text_color(t.working).child(facts[0])).child(div().child(` · ${facts.slice(1).join(" · ")}`))))
            .when(!live, (el) => el.child(facts.join(" · ")))))
          .when(!on && Boolean(p.reply), (el) => el.child(div().text_size(11.5).line_height("16px").text_color(t.muted).truncate().child(summary(p))))
          // Read in full: the reply as Markdown, then what it changed.
          .when(on, (el) => el.child(v_flex().mt(4).pt(6).gap(6).border_t_1().border_color(t.border)
            .child(p.reply ? TextView.markdown(`reply-${all.length - i}`, p.reply).selectable(true).text_size(12.5) : div().text_size(12).text_color(t.dim).child(live ? "Working…" : "(no reply text)"))
            .when(p.edits.length > 0, (el) => el.child(v_flex().gap(1).text_size(11).text_color(t.dim)
              .child(div().child("Changed"))
              .children(p.edits.map((x) => div().truncate().text_color(t.muted).child(x.replace(home(), "~")))))))));
    };
    const files = filesOf(all, home());
    const links = linksOf(all);
    // A file: its prompt's card, drawn and open.
    const openFile = (f, cx) => {
      this.view = "prompts";
      this.shown = Math.max(this.shown ?? SHOWN, f.prompt + 1);
      this.at = this.open = f.prompt;
      this.scroll.scroll_to_item(f.prompt);
      this.handle.focus();
      cx.notify();
    };
    const fileRow = (f, i) => h_flex().id(`file-${i}`).h(30).px(10).gap(8).items_center().rounded(7).cursor_pointer()
      .when(this.fileAt === i, (el) => el.bg(t.raised)).hover((x) => x.bg(t.hover))
      .on_click((_e, cx) => { this.fileAt = i; openFile(f, cx); })
      .child(div().flex_none().max_w(220).truncate().text_size(12.5).text_color(t.foreground).child(f.name))
      .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(f.folder))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(ago(f.at)));
    const KIND = { pr: "PR", issue: "Issue", artifact: "Claude", web: "Web" };
    const openLink = (l, cx) => cx.open_url(l.url);
    const linkRow = (l, i) => h_flex().id(`link-${i}`).h(30).px(10).gap(8).items_center().rounded(7).cursor_pointer()
      .when(this.linkAt === i, (el) => el.bg(t.raised)).hover((x) => x.bg(t.hover)).tooltip(l.url)
      .on_click((_e, cx) => { this.linkAt = i; openLink(l, cx); cx.notify(); })
      .child(div().flex_none().w(40).text_size(10.5).text_color(l.kind === "web" ? t.dim : t.accent).child(KIND[l.kind]))
      .child(div().flex_none().max_w(220).truncate().text_size(12.5).text_color(t.foreground).child(l.title))
      .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(l.where))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(ago(l.at)));
    const pictures = picturesOf(all, home());
    const openPicture = (x, cx) => { showPicture(x.path); cx.notify(); };
    const pictureRow = (x, i) => h_flex().id(`picture-${i}`).h(56).px(10).gap(10).items_center().rounded(7).cursor_pointer()
      .when(this.picAt === i, (el) => el.bg(t.raised)).hover((s) => s.bg(t.hover)).tooltip(x.path)
      .on_click((_e, cx) => { this.picAt = i; openPicture(x, cx); })
      .child(div().w(64).h(44).flex_none().rounded(4).overflow_hidden().bg(t.raised).flex().items_center().justify_center()
        .when(Boolean(this.thumbs[x.path]), (el) => el.child(image(`${THUMBS}/${this.thumbs[x.path]}`).w(64).h(44)))
        .when(!this.thumbs[x.path], (el) => el.child(svg("mods/lumiherd-prompts/image.svg").size(16).text_color(t.dim))))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().truncate().text_size(12.5).text_color(t.foreground).child(x.name))
        .child(div().truncate().text_size(11).text_color(t.dim).child(x.folder)))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(ago(x.at)));
    const pick = (id, label, n) => h_flex().id(`timeline-view-${id}`).h(18).px(6).flex_none().items_center().rounded(4).cursor_pointer()
      .text_color(this.view === id ? t.foreground : t.dim).when(this.view === id, (el) => el.bg(t.raised))
      .hover((s) => s.text_color(t.foreground))
      .on_click((_e, cx) => { this.view = id; this.handle.focus(); cx.notify(); })
      .child(n ? `${label} ${n}` : label);
    return v_flex().id("lumiherd-prompts").track_focus(this.handle).size_full().min_h(0).rounded(10).overflow_hidden()
      .bg(t.background).border_1().border_color(t.border).text_color(t.foreground).text_size(13)
      .on_key_down((e, cx) => {
        if (this.view === "files") {
          if (!files.length) return;
          if (e.key === "down") this.fileAt = Math.min(files.length - 1, this.fileAt + 1);
          else if (e.key === "up") this.fileAt = Math.max(0, this.fileAt - 1);
          else if (e.key === "enter" && files[this.fileAt]) return openFile(files[this.fileAt], cx);
          else return;
          cx.notify();
          return;
        }
        if (this.view === "pictures") {
          if (!pictures.length) return;
          if (e.key === "down") this.picAt = Math.min(Math.min(pictures.length, this.picShown) - 1, this.picAt + 1);
          else if (e.key === "up") this.picAt = Math.max(0, this.picAt - 1);
          else if (e.key === "enter" && pictures[this.picAt]) return openPicture(pictures[this.picAt], cx);
          else return;
          cx.notify();
          return;
        }
        if (this.view === "links") {
          if (!links.length) return;
          if (e.key === "down") this.linkAt = Math.min(links.length - 1, this.linkAt + 1);
          else if (e.key === "up") this.linkAt = Math.max(0, this.linkAt - 1);
          else if (e.key === "enter" && links[this.linkAt]) return openLink(links[this.linkAt], cx);
          else return;
          cx.notify();
          return;
        }
        if (!list.length) return;
        if (e.key === "down") this.at = Math.min(list.length - 1, this.at + 1);
        else if (e.key === "up") this.at = Math.max(0, this.at - 1);
        else if (e.key === "enter") this.open = this.open === this.at ? null : this.at;
        else if (e.key === "escape") this.open = null;
        else return;
        if (this.open != null && e.key !== "enter" && e.key !== "escape") this.open = this.at;
        cx.notify();
      })
      .child(h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
        .child(h_flex().flex_none().gap(1).p(1).rounded(5).border_1().border_color(t.border).text_size(11)
          .child(pick("prompts", "Prompts", all.length)).child(pick("files", "Files", files.length)).child(pick("links", "Links", links.length)).child(pick("pictures", "Pictures", pictures.length)))
        .child(div().flex_1().min_w(0).truncate().text_right().text_size(12).text_color(t.dim).child(this.name()))
        // As the CLI words them: ↓ what it wrote this session, and the context it holds now.
        .when(list.length > 0, (el) => el.child(div().flex_none().text_size(12).text_color(t.dim)
          .child([`↓ ${count(all.reduce((n, p, i) => n + (i === 0 && working && this.live ? this.live.tokens : p.tokens || 0), 0))}`,
            this.context ? `context ${count(this.context)}` : ""].filter(Boolean).join(" · ")))))
      .when(Boolean(this.note), (el) => el.child(div().px(14).py(10).text_size(12).text_color(t.dim).child(this.note)))
      .when(Boolean(shared("lumiherd.private")), (el) => el.child(div().px(14).py(10).text_size(12).text_color(t.dim).child("Hidden: privacy is on (the eye in the sidebar)")))
      .when(!shared("lumiherd.private") && this.view === "files", (el) => el.child(v_flex().id("files-scroll").flex_1().min_h(0).overflow_y_scrollbar().px(8).pt(6).pb(8)
        .when(!files.length && !this.note, (el) => el.child(div().px(6).py(4).text_size(12).text_color(t.dim).child("No files changed yet")))
        .children(files.map(fileRow))))
      .when(!shared("lumiherd.private") && this.view === "links", (el) => el.child(v_flex().id("links-scroll").flex_1().min_h(0).overflow_y_scrollbar().px(8).pt(6).pb(8)
        .when(!links.length && !this.note, (el) => el.child(div().px(6).py(4).text_size(12).text_color(t.dim).child("No links yet")))
        .children(links.map(linkRow))))
      .when(!shared("lumiherd.private") && this.view === "pictures", (el) => el.child(v_flex().id("pictures-scroll").flex_1().min_h(0).overflow_y_scrollbar().px(8).pt(6).pb(8)
        .when(!pictures.length && !this.note, (el) => el.child(div().px(6).py(4).text_size(12).text_color(t.dim).child("No pictures yet")))
        .children(pictures.slice(0, this.picShown).map(pictureRow))
        .when(pictures.length > this.picShown, (el) => el.child(div().id("pictures-older").mx(10).my(6).px(10).py(6).rounded(6).cursor_pointer()
          .border_1().border_color(t.border).text_size(12).text_color(t.muted).hover((x) => x.bg(t.hover))
          .on_click((_e, cx) => { this.picShown += PICTURES; cx.spawn(async (cx) => { await this.stage(); cx.notify(); }); cx.notify(); })
          .child(`Show older (${pictures.length - this.picShown} more)`)))))
      .when(!shared("lumiherd.private") && this.view === "prompts", (el) => el.child(v_flex().id("prompts-scroll").track_scroll(this.scroll).flex_1().min_h(0).overflow_y_scrollbar().pl(8).pr(8).pt(6).pb(8)
        .children(list.map(item))
        .when(all.length > list.length, (el) => el.child(div().id("prompts-older").mx(22).my(6).px(10).py(6).rounded(6).cursor_pointer()
          .border_1().border_color(t.border).text_size(12).text_color(t.muted).hover((x) => x.bg(t.hover))
          .on_click((_e, cx) => { this.shown = list.length + SHOWN; cx.notify(); })
          .child(`Show older (${all.length - list.length} more)`)))));
  }
}
