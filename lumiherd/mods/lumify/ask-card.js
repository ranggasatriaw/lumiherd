// The question an agent asks in its terminal (ask.js), as buttons in the Summary. A
// button presses the dialog's own key there, after looking that it still asks the same;
// an own answer goes on the dialog's own line for it.
// collect.js reads the questions into shared "lumify.asks", by agent.
import { div } from "gpui-kit";
import { h_flex, v_flex, Input, InputState } from "gpui-base";
import { hc, shared, setShared } from "herdr";
import { C, button, link, openTerminal } from "./ui.js";
import { parseAsk, stepOf, writing } from "./ask.js";

const CHANGED = "The question in the terminal changed. Look again before you answer.";
const FAILED = "That didn't arrive. Answer it in its terminal.";

export async function readScreen(address) {
  const r = await hc(["read", address, "--lines", "60"]).catch(() => null);
  return r?.code === 0 ? r.stdout : null;
}

export class AskCard {
  constructor() {
    this.busy = new Set(); // the agents an answer is on its way to
    this.note = null;   // { address, text }
    this.input = null;
    this.asked = null;  // the question the text in the box answers
    this.drafts = {};   // question -> its unsent answer
  }

  init() {
    this.input = InputState.new({ placeholder: "Write my own answer" });
    this.input.on("submit", (_e, cx) => { if (this.at?.ask.own) this.own(this.at.address, this.at.ask, cx); });
  }

  keyOf(address, ask) { return JSON.stringify([address, ask.steps.map((s) => s.name), ask.question, ask.options.map((o) => o.label)]); }

  swap(address, ask) {
    const key = this.keyOf(address, ask);
    if (this.asked === key) return;
    if (this.asked) this.drafts[this.asked] = this.input.value();
    this.asked = key;
    this.input.set_value(this.drafts[key] ?? "");
    delete this.drafts[key];
  }

  forget(key) {
    delete this.drafts[key];
    if (this.asked === key) this.input?.set_value("");
  }

  put(address, ask) { setShared("lumify.asks", { ...(shared("lumify.asks") ?? {}), [address]: ask }); }

  // Presses a key if the terminal still shows `ask`. Null, or why it wasn't pressed. On
  // the line for an own answer a number would be typed, so that line is left first.
  async key(address, ask, key) {
    const screen = await readScreen(address), now = parseAsk(screen);
    if (JSON.stringify(now) !== JSON.stringify(ask)) { this.put(address, now); return CHANGED; }
    const typing = writing(screen);
    if (typing && key === ask.own) return null;
    const r = await hc(["keys", address, ...(typing ? ["up"] : []), key]).catch(() => null);
    return r?.code === 0 ? null : FAILED;
  }

  press(address, ask, key, cx) {
    if (this.busy.has(address)) return;
    this.busy.add(address); this.note = null; cx.notify();
    setShared("lumify.selected", address);
    cx.spawn(async (cx) => {
      try {
        const why = await this.key(address, ask, key);
        if (why) this.note = { address, text: why };
        else { if (ask.own) this.forget(this.keyOf(address, ask)); await cx.sleep(300); this.put(address, parseAsk(await readScreen(address))); }
      } finally { this.busy.delete(address); cx.notify(); }
    });
  }

  own(address, ask, cx) {
    const text = this.input.value().trim(), key = this.keyOf(address, ask);
    if (!text || this.asked !== key || this.busy.has(address)) return;
    this.note = null;
    setShared("lumify.selected", address);
    cx.spawn(async (cx) => {
      const why = await this.write(address, ask, text, cx);
      if (why) this.note = { address, text: why };
      else this.forget(key);
      cx.notify();
    });
  }

  // An own answer: its number opens a line, the text goes there. Null, or why it didn't arrive.
  async write(address, ask, text, cx) {
    if (this.busy.has(address)) return "Still sending the last answer.";
    this.busy.add(address);
    try {
      const why = await this.key(address, ask, ask.own);
      if (why) return why;
      await cx.sleep(300);
      const screen = await readScreen(address);
      if (!writing(screen) || JSON.stringify(parseAsk(screen)) !== JSON.stringify(ask)) return FAILED;
      const r = await hc(["send", address, "--force", "--", text]).catch(() => null);
      if (r?.code !== 0) return FAILED;
      await cx.sleep(300);
      this.put(address, parseAsk(await readScreen(address)));
      return null;
    } finally { this.busy.delete(address); }
  }

  render(a, ask, cx) {
    this.at = { address: a.address, ask };
    if (ask.own && this.asked !== this.keyOf(a.address, ask)) cx.spawn(async (cx) => { this.swap(a.address, ask); cx.notify(); });
    const press = (key) => (_e, cx) => this.press(a.address, ask, key, cx);
    const option = (o) => v_flex().id(`ask-${o.key}`).flex_1().min_w(190).px(14).py(10).gap(3).rounded(13).border(1).cursor_pointer()
      .border_color(o.on ? C.amber : C.idle).bg(o.on ? C.rail : C.ink).hover((s) => s.bg(C.rail)).on_click(press(o.key))
      .child(div().whitespace_normal().text_size(14.5).font_semibold().child(ask.kind === "many" ? `${o.on ? "☑" : "☐"} ${o.label}` : o.label))
      .when(Boolean(o.note) && o.note !== o.label, (el) => el.child(div().whitespace_normal().text_size(12.5).text_color(C.faint).child(o.note)));
    const answer = (x, i) => h_flex().id(`answer-${i}`).gap(10).items_start().text_size(14)
      .child(div().w(120).flex_none().truncate().text_color(C.faint).child(x.name)).child(div().flex_1().min_w(0).whitespace_normal().child(x.text));
    return v_flex().id("ask").flex_none().max_h(420).overflow_y_scroll().mx(12).mb(12).p(14).gap(10).rounded(15).border(1).border_color(C.amber)
      .when(this.busy.has(a.address), (el) => el.opacity(0.6))
      .when(ask.steps.length > 1, (el) => el.child(h_flex().gap(12).flex_wrap().text_size(12.5).text_color(C.faint).children(ask.kind === "review" ? [] : [div().font_semibold().text_color(C.amber).child(`${stepOf(ask)} of ${ask.steps.length}`)])
        .children(ask.steps.map((s) => div().child(s.done ? `${s.name} ✓` : s.name)))))
      .child(div().whitespace_normal().text_size(15.5).font_bold().child(ask.kind === "review" ? "Send these answers?" : ask.question))
      .when(ask.kind === "review", (el) => el.child(v_flex().gap(5).children(ask.answers.map(answer))))
      .when(ask.options.length > 0, (el) => el.child(h_flex().gap(8).flex_wrap().items_stretch().children(ask.options.map(option))))
      .when(Boolean(ask.own), (el) => el.child(h_flex().gap(8).items_center()
        .child(h_flex().flex_1().min_w(0).h(36).px(10).items_center().rounded(11).border(1).border_color(C.idle).child(Input.new(this.input).w_full().text_size(14)))
        .child(button("ask-own", "Answer", (_e, cx) => this.own(a.address, ask, cx), { bg: C.card, fg: C.ink }))))
      .child(h_flex().gap(10).items_center()
        .when(ask.kind === "many", (el) => el.child(button("ask-next", "Next", press("right"), { bg: C.amber, fg: C.ink })))
        .when(ask.kind === "review", (el) => el.child(button("ask-submit", "Submit answers", press("1"), { bg: C.amber, fg: C.ink })))
        .child(link("ask-terminal", "Open terminal", () => openTerminal(a.address)))
        .when(this.note?.address === a.address, (el) => el.child(div().flex_1().min_w(0).whitespace_normal().text_size(12.5).text_color(C.amber).child(this.note?.text ?? ""))));
  }
}
