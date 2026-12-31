// The Terminals page's bar: the shown space and its tabs. Closing one always goes through
// lumiherd-close, which says what ends.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, spaces, run, openOverlay } from "herdr";
import { C, stop, nameOf, isPrivate, ended, windowButtons, DOT } from "./ui.js";
import { cardOf } from "./board.js";
import { hidden } from "./facts.js";

export class TabBar {
  render() {
    const space = spaces().find((s) => s.active), all = agents(), list = ended();
    const tab = (t, i) => {
      const a = all.find((x) => x.tab === t.id), auto = /^(\d+|tb?[0-9a-z]+)$/.test(t.name);
      const name = a ? nameOf(a) : auto ? `Terminal ${i + 1}` : hidden(t.name, "project", isPrivate());
      return h_flex().id(`tab-${t.id}`).flex_none().h(32).px(12).gap(8).items_center().rounded(10).text_size(13).cursor_pointer()
        .bg(t.active ? C.rail : C.ink).text_color(t.active ? C.light : C.quiet).hover((s) => s.bg(C.rail)).on_mouse_down("left", stop).on_click(() => run("tab.select", { id: t.id }))
        .when(Boolean(a), (el) => el.child(div().size(8).flex_none().rounded(4).bg(DOT[cardOf(a, list[a.address])])))
        .child(div().max_w(180).truncate().child(name))
        .child(div().id(`tab-close-${t.id}`).flex_none().p(2).rounded(5).tooltip("Close tab").text_color(C.faint).hover((s) => s.text_color(C.light)).on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "lumiherd-close", kind: "dialog", width: 380, height: 150, props: { tabs: [t.id] } }); }).child(svg("mods/lumiherd-footer/x.svg").size(12)));
    };
    return h_flex().size_full().min_w(0).px(6).gap(6).items_center().bg(C.ink).text_color(C.light)
      .child(div().flex_none().max_w(220).truncate().px(6).text_size(16).font_bold().child(space ? hidden(space.name, "project", isPrivate()) : ""))
      .child(h_flex().id("lumify-tabs").flex_1().min_w(0).gap(4).overflow_x_scrollbar().children((space?.tabs ?? []).map(tab)))
      .child(h_flex().id("tab-new").size(30).flex_none().items_center().justify_center().rounded(9).tooltip("New tab").text_color(C.quiet).cursor_pointer().hover((s) => s.bg(C.rail)).on_mouse_down("left", stop)
        .on_click(() => openOverlay({ mod: "lumiherd-new-menu", kind: "popup", width: 340, height: 640 })).child(svg("mods/lumiherd-footer/plus.svg").size(15)))
      .children(windowButtons(C.quiet));
  }
}
