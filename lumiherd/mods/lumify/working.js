// Working | Idle: what each working agent does now, with its plan-progress steps when
// it has them, and the agents with nothing left to look at. With nobody working it shows
// the idle ones.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { C, empty, link, tabs, board, factsOf, nameOf, projectOf, textOf, when, move, select, selected } from "./ui.js";

const SEGMENTS = 14; // more steps than this and each would be a dot: one bar instead

export class Working {
  constructor() { this.tab = "working"; }

  render() {
    const b = board(), tab = b.working.length || !b.idle.length ? this.tab : "idle", list = b[tab], open = selected()?.address;
    return v_flex().size_full().min_h(0).text_color(C.ink)
      .child(h_flex().flex_none().px(10).pt(10).pb(6).child(tabs("agents", [["working", `Working ${b.working.length}`], ["idle", `Idle ${b.idle.length}`]], tab, (t, cx) => { this.tab = t; cx.notify(); })))
      .when(!list.length, (el) => el.child(empty(tab === "working" ? "Nobody is working." : "No idle agents.")))
      .when(list.length > 0, (el) => el.child(v_flex().id("agents-list").flex_1().min_h(0).overflow_y_scrollbar().px(8).pb(8).gap(2)
        .children(list.map((a) => (tab === "working" ? this.working(a, a.address === open) : this.idle(a, a.address === open))))));
  }

  row(a, on, second) {
    return h_flex().id(`agent-${a.address}`).flex_none().px(10).py(8).gap(14).items_center().rounded(13).cursor_pointer()
      .when(on, (el) => el.bg(C.board)).hover((s) => s.bg(C.board)).on_click(() => select(a.address))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(14.5).font_bold().child(nameOf(a)))
        .child(div().truncate().text_size(13).text_color(C.soft).child(second)));
  }

  working(a, on) {
    const f = factsOf(a.address), steps = f.steps ?? [], done = steps.filter((s) => s.state === "done" || s.state === "skipped").length;
    const now = steps.find((s) => s.state === "active") ?? steps.find((s) => s.state !== "done" && s.state !== "skipped");
    const share = steps.length ? done / steps.length : 0;
    return this.row(a, on, textOf(now?.title || f.prompt || a.title || ""))
      .child(v_flex().flex_none().w(132).gap(6)
        .child(h_flex().justify_between().text_size(12.5)
          .child(div().font_semibold().child(steps.length ? (now ? `Step ${Math.min(done + 1, steps.length)} of ${steps.length}` : "All steps done") : ""))
          .child(div().text_color(C.soft).child(when(a))))
        .when(steps.length > 0 && steps.length <= SEGMENTS, (el) => el.child(h_flex().gap(3).children(steps.map((s) => div().flex_1().h(7).rounded(4).bg(s.state === "done" || s.state === "skipped" ? C.blue : C.rest)))))
        .when(steps.length > SEGMENTS, (el) => el.child(h_flex().h(7).rounded(4).bg(C.rest).child(div().h(7).rounded(4).bg(C.blue).w(Math.round(132 * share))))));
  }

  idle(a, on) {
    return this.row(a, on, projectOf(a))
      .child(div().flex_none().text_size(12.5).text_color(C.soft).child(when(a)))
      .child(link(`unread-${a.address}`, "Mark as unread", () => move(a, "needs")));
  }
}
