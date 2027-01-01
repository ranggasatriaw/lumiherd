// The agent card: who it is, Summary | Terminal, and in the Summary its picture, whole
// reply, steps and a box to write to it, or the question it asks (ask-card.js). The
// Terminal is the layout's own block, which follows Herdr's chosen agent (openTerminal
// chooses it). While the card shows a pull request (pr-card.js), its head names that.
import { div, image, svg } from "gpui-kit";
import { h_flex, v_flex, TextView, Textarea, TextareaState } from "gpui-base";
import { agents, focused, run, settings, shared, setShared } from "herdr";
import { C, icon, showing, selected, select, openTerminal, factsOf, nameOf, projectOf, textOf, askOf, machineOf, refOf, isPrivate, button, TONE, HERE } from "./ui.js";
import { hidden, fit } from "./facts.js";
import { enlarge } from "./picture.js";
import { AskCard } from "./ask-card.js";
import { sendTo } from "./send.js";

export class AgentHead {
  constructor() { this.focus = undefined; }

  render() {
    // Herdr's own choice (its keys, Lumi, the Terminals page) changes this card too.
    const f = focused()?.agent ?? null;
    if (this.focus === undefined) this.focus = f;
    else if (f !== this.focus) {
      this.focus = f;
      if (f && agents().some((a) => a.address === f)) setShared("lumify.selected", f);
    }
    const a = selected(), view = showing("agent-body");
    const pr = view === "pr" && shared("lumify.pr");
    if (pr) return this.prHead(pr);
    if (!a) return h_flex().size_full();
    const m = machineOf(a.address);
    const tab = (key, label, onClick) => h_flex().id(`view-${key}`).h(32).px(12).items_center().rounded(10).text_size(13).font_semibold().cursor_pointer()
      .bg(view === key ? C.card : C.rail).text_color(view === key ? C.ink : C.quiet).on_click(onClick).child(label);
    return h_flex().size_full().pl(18).pr(12).gap(10).items_center().text_color(C.light)
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(16).font_bold().child(nameOf(a)))
        .child(div().truncate().text_size(12.5).text_color(C.faint).child(`${projectOf(a)} · ${a.program?.name ?? "Agent"} · ${m ? hidden(m, "project", isPrivate()) : HERE()}`)))
      .child(h_flex().flex_none().p(3).rounded(13).bg(C.rail).child(tab("summary", "Summary", () => select(a.address))).child(tab("terminal", "Terminal", () => openTerminal(a.address))))
      .child(icon("agent-expand", "mods/lumiherd-footer/panel-right.svg", "Open its tab in Terminals", () => {
        openTerminal(a.address);
        run("tab.select", { id: a.tab });
        run("layout.select", { stack: "pages", child: "terminals" });
      }));
  }

  prHead(pr) {
    return h_flex().size_full().pl(18).pr(12).gap(8).items_center().text_color(C.light)
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(16).font_bold().child(pr.title ? textOf(pr.title) : "Pull request"))
        .child(div().truncate().text_size(12.5).text_color(C.faint).child(refOf(pr.ref))))
      .when(Boolean(pr.label), (el) => el.child(div().flex_none().px(10).py(3).rounded(10).bg(TONE[pr.tone] ?? C.board).text_color(C.ink).text_size(12.5).font_semibold().child(pr.label)))
      .child(button("pr-github", "GitHub ↗", (_e, cx) => cx.open_url(pr.url), { bg: C.rail, fg: C.quiet }))
      .child(button("pr-close", "Close", () => run("layout.select", { stack: "agent-body", child: "summary" }), { bg: C.rail, fg: C.quiet }));
  }
}

const MARK = { done: "✓", skipped: "–", active: "●", error: "✕" };

export class Summary {
  init(cx) {
    this.card = new AskCard();
    this.card.init();
    this.input = TextareaState.new({ placeholder: "Message this agent", rows: 1 });
    this.input.set_auto_grow(1, 5);
    this.typed = ["", ""]; // the box's last two texts: Enter's own new line is in the newest
    this.input.on("change", () => {
      const v = this.input.value();
      if (v !== this.typed[1]) this.typed = [this.typed[1], v];
      // Written to an agent the card picked by itself: now it's chosen, so the card stays.
      if (v.trim() && this.boxFor && shared("lumify.selected") !== this.boxFor) setShared("lumify.selected", this.boxFor);
    });
    this.input.on("submit", (e, cx) => { if (!e?.shift) this.send(this.beforeEnter(), cx); });
    this.boxFor = null;    // the agent the text in the box is for
    this.drafts = {};      // address -> its unsent text
    this.note = null;      // { address, text }
    this.sending = new Set();
    this.width = 420;      // the card's, measured
    this.asked = null;
  }

  beforeEnter() {
    const [before, now] = [this.typed[0], this.input.value()];
    for (let i = 0; i < now.length; i++) if (now[i] === "\n" && now.slice(0, i) + now.slice(i + 1) === before) return before;
    return now;
  }

  put(text) { this.input.set_value(text); this.typed = [text, text]; }

  // Each agent has its own unsent text, so a message never goes to another one.
  swap(address) {
    if (this.boxFor === address) return;
    if (this.boxFor) this.drafts[this.boxFor] = this.input.value();
    this.boxFor = address;
    this.put(this.drafts[address] ?? "");
  }

  send(text, cx) {
    const to = this.boxFor;
    if (!to || !text.trim()) return;
    if (this.sending.has(to)) return this.put(text);
    this.sending.add(to); this.note = null; this.put(""); cx.notify();
    cx.spawn(async (cx) => {
      const why = await sendTo(to, text.trim());
      this.sending.delete(to);
      if (why) {
        const back = (since) => (since ? `${text}\n${since}` : text);
        if (this.boxFor === to) this.put(back(this.input.value())); else this.drafts[to] = back(this.drafts[to]);
        this.note = { address: to, text: why };
      }
      cx.notify();
    });
  }

  render(cx) {
    const a = selected();
    if (!a) return v_flex().size_full().px(18).text_color(C.quiet).text_size(14).child("Start an agent to see it here.");
    if (this.boxFor !== a.address) cx.spawn(async (cx) => { this.swap(a.address); cx.notify(); });
    if (this.asked !== a.address) { this.asked = a.address; setShared("lumify.read", { address: a.address, at: Date.now() }); }
    const f = factsOf(a.address), dark = isPrivate(), steps = f.steps ?? [];
    const ask = dark ? null : askOf(a);
    const shown = f.picture && fit(f.picture, this.width - 36, 460);
    const step = (s, i) => h_flex().id(`step-${i}`).gap(8).items_start().text_size(13.5)
      .child(div().w(14).flex_none().text_color(s.state === "active" ? C.blue : C.faint).child(MARK[s.state] ?? "○"))
      .child(div().flex_1().min_w(0).whitespace_normal().text_color(s.state === "active" ? C.light : C.quiet).when(s.state === "active", (el) => el.font_semibold()).child(textOf(s.title)));
    return v_flex().id("summary").size_full().min_h(0).text_color(C.light)
      // Measured in the window's pixels, which Herdr's zoom makes larger than these.
      .on_size_change((size, cx) => { const w = Math.round(size.width / (Number(settings().zoom) || 1)); if (Math.abs(w - this.width) > 2) { this.width = w; cx.notify(); } })
      .child(v_flex().id("summary-scroll").flex_1().min_h(0).overflow_y_scrollbar().px(18).pt(2).pb(10).gap(12)
        .when(Boolean(f.picture) && !dark, (el) => el.child(h_flex().child(div().id("summary-picture").flex_none().w(shown.width).h(shown.height).overflow_hidden().rounded(12).tooltip("Show it larger").cursor_pointer().on_click(() => enlarge(f.picture.large)).child(image(f.picture.large).w(shown.width).h(shown.height).rounded(12)))))
        .when(Boolean(f.reply), (el) => el.child(dark ? div().child(textOf(f.reply)) : TextView.markdown(`reply-${a.address}`, f.reply).raw_html(false).selectable(true).text_size(14)))
        .when(!f.reply && Boolean(f.screen), (el) => el.child(div().whitespace_normal().font_family(settings().font_family).text_size(12).line_height("18px").text_color(C.quiet).child(textOf(f.screen))))
        .when(!f.reply && !f.screen, (el) => el.child(div().text_size(14).text_color(C.quiet).child(f.prompt ? textOf(f.prompt) : "No reply yet.")))
        .when(steps.length > 0, (el) => el.child(v_flex().gap(4).children(steps.map(step)))))
      .child(ask ? this.card.render(a, ask, cx) : a.status === "blocked" ? this.answer(a) : this.box(a));
  }

  answer(a) {
    return h_flex().flex_none().px(18).pb(14).pt(6).gap(12).items_center()
      .child(div().flex_1().min_w(0).text_size(14).child("Answer it in its terminal"))
      .child(button("answer", "Open terminal", () => openTerminal(a.address), { bg: C.amber, fg: C.ink }));
  }

  box(a) {
    const busy = this.sending.has(a.address);
    return v_flex().flex_none().px(12).pb(12).pt(6).gap(6)
      .child(h_flex().gap(8).items_end()
        .child(div().flex_1().min_w(0).px(8).py(4).rounded(13).border(1).border_color(C.idle).child(Textarea.new(this.input).w_full().text_size(14)))
        .child(button("send", busy ? "Sending…" : "Send", (_e, cx) => this.send(this.input.value(), cx), { bg: C.card, fg: C.ink })))
      .when(this.note?.address === a.address, (el) => el.child(div().px(8).whitespace_normal().text_size(12.5).text_color(C.amber).child(this.note?.text ?? "")));
  }
}
