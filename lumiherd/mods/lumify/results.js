// Finished | Pull requests: each ended turn with the picture it sent, what it says and
// its pull request; and your open pull requests in the open spaces' repos.
import { div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared } from "herdr";
import { C, empty, button, link, tabs, board, factsOf, nameOf, projectOf, textOf, when, prText, move, select, isPrivate } from "./ui.js";
import { firstSentence } from "./board.js";
import { hidden } from "./facts.js";

const TONE = { good: "#cdeed6", bad: "#ffd3d6", wait: C.board, plain: C.board };
const plain = { bg: C.board, fg: C.ink };

export class Results {
  constructor() { this.tab = "finished"; }

  render() {
    const list = board().finished, prs = shared("lumify.prs") ?? { list: [], error: null };
    const items = this.tab === "finished" ? list.map((a) => this.item(a)) : prs.list.map((p) => this.pr(p));
    const none = this.tab === "finished" ? "Nothing finished yet." : prs.error ?? (shared("lumify.prs") ? "You have no open pull requests here." : "Asking GitHub…");
    return v_flex().size_full().min_h(0).text_color(C.ink)
      .child(h_flex().flex_none().px(10).pt(10).pb(6).child(tabs("results", [["finished", `Finished ${list.length}`], ["prs", `Pull requests ${prs.list.length}`]], this.tab, (t, cx) => { this.tab = t; cx.notify(); })))
      .when(!items.length, (el) => el.child(empty(none)))
      .when(items.length > 0 && this.tab === "prs" && Boolean(prs.error), (el) => el.child(div().flex_none().px(18).pb(6).whitespace_normal().text_size(13).text_color(C.soft).child(prs.error)))
      .when(items.length > 0, (el) => el.child(v_flex().id("results-list").flex_1().min_h(0).overflow_y_scrollbar().px(18).pb(14).gap(12).children(items)));
  }

  item(a) {
    const f = factsOf(a.address), said = firstSentence(f.reply) || f.prompt || "", id = a.address;
    return h_flex().id(`done-${id}`).flex_none().pt(12).gap(14).items_start().border_t(1).border_color(C.line)
      .when(Boolean(f.picture) && !isPrivate(), (el) => el.child(div().id(`done-pic-${id}`).flex_none().tooltip("Show it larger").cursor_pointer().on_click(() => select(id)).child(image(f.picture.small).w(150).h(100).rounded(10))))
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(div().truncate().text_size(16).font_bold().child(nameOf(a)))
        .child(div().truncate().text_size(13).text_color(C.soft).child(`${projectOf(a)} · ${when(a)}`))
        .when(Boolean(said), (el) => el.child(div().max_h(63).overflow_hidden().whitespace_normal().text_size(14).line_height("21px").child(textOf(said))))
        .when(Boolean(f.pr), (el) => el.child(div().text_size(13).child(prText(f.pr))))
        .child(h_flex().mt(6).gap(8).flex_wrap()
          .when(Boolean(f.port), (el) => el.child(button(`page-${id}`, "Open page", (_e, cx) => cx.open_url(`http://localhost:${f.port}`))))
          .when(Boolean(f.pr), (el) => el.child(button(`pr-${id}`, "View PR", (_e, cx) => cx.open_url(f.pr.url), f.port ? plain : undefined)))
          .child(button(`read-${id}`, "Open", () => select(id), plain)))
        .child(h_flex().ml(-6).gap(8).flex_wrap()
          .child(link(`seen-${id}`, "Mark as seen", () => move(a, "idle")))
          .child(link(`unread-${id}`, "Mark as unread", () => move(a, "needs")))));
  }

  pr(p) {
    return h_flex().id(`mine-${p.url}`).flex_none().pt(12).gap(12).items_start().border_t(1).border_color(C.line).cursor_pointer().hover((s) => s.opacity(0.75))
      .on_click((_e, cx) => cx.open_url(p.url))
      .child(v_flex().flex_1().min_w(0)
        .child(div().whitespace_normal().text_size(14.5).font_semibold().child(textOf(p.title)))
        .child(div().text_size(13).text_color(C.soft).child(isPrivate() ? `${hidden(p.ref.split(" ")[0], "project", true)} ${p.ref.split(" ")[1]}` : p.ref)))
      .child(div().flex_none().px(10).py(3).rounded(10).bg(TONE[p.tone] ?? C.board).text_size(12.5).font_semibold().child(p.label));
  }
}
