// Pull requests: your open ones in the open spaces' repos. A click opens it on GitHub.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared } from "herdr";
import { C, title, empty, textOf, isPrivate } from "./ui.js";
import { hidden } from "./facts.js";

const TONE = { good: "#cdeed6", bad: "#ffd3d6", wait: C.board, plain: C.board };

export class Prs {
  render() {
    const { list, error } = shared("lumify.prs") ?? { list: [], error: "Asking GitHub…" };
    return v_flex().size_full().min_h(0).text_color(C.ink).child(title(`Pull requests ${list.length}`))
      .when(!list.length, (el) => el.child(empty(error ?? "You have no open pull requests here.")))
      .when(list.length > 0 && Boolean(error), (el) => el.child(div().flex_none().px(18).pb(6).whitespace_normal().text_size(13).text_color(C.soft).child(error)))
      .when(list.length > 0, (el) => el.child(v_flex().id("prs-list").flex_1().min_h(0).overflow_y_scrollbar().px(18).pb(14).gap(12).children(list.map((p) => this.pr(p)))));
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
