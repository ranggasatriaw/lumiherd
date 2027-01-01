// The rail: the brand row, the pages with the open spaces, New agent and Settings.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, spaces, run, openOverlay, shared, setShared, window } from "herdr";
import { C, DOT, icon, showing, isPrivate, ended, everywhere } from "./ui.js";
import { cardOf } from "./board.js";
import { hidden } from "./facts.js";
import { Collector } from "./collect.js";

const page = (id) => run("layout.select", { stack: "pages", child: id });

export class Brand {
  render() {
    const on = isPrivate();
    return h_flex().size_full().pl(window()?.platform === "macos" && !window()?.fullscreen ? 82 : 16).pr(10).gap(2).items_center().bg(C.ink).text_color(C.light)
      .child(div().flex_1().min_w(0).truncate().text_size(18).font_bold().child("Lumify"))
      .child(icon("lumify-private", `mods/lumiherd-footer/${on ? "eye-off" : "eye"}.svg`, on ? "Show names" : "Hide names", () => setShared("lumiherd.private", !on), on ? C.amber : C.quiet))
      .child(icon("lumify-lumiherd", "mods/lumiherd-footer/panel-left.svg", "Switch to Lumiherd", () => run("layout.switch", { name: "lumiherd" })));
  }
}

export class Rail {
  init(cx) { new Collector().start(cx); }

  render() {
    const at = showing("pages"), all = agents(), list = ended(), waiting = everywhere().needs.length;
    const nav = (id, label, count) => {
      const on = at === id;
      return h_flex().id(`page-${id}`).flex_none().h(38).px(12).items_center().justify_between().rounded(12).cursor_pointer()
        .bg(on ? C.card : C.ink).text_color(on ? C.ink : C.quiet).text_size(14.5).when(on, (el) => el.font_semibold()).when(!on, (el) => el.hover((s) => s.bg(C.rail)))
        .on_click(() => page(id)).child(label)
        .when(count > 0, (el) => el.child(h_flex().h(20).min_w(20).px(6).items_center().justify_center().rounded(10).bg(C.amber).text_color(C.ink).text_size(12).font_semibold().child(String(count))));
    };
    const space = (s) => h_flex().id(`space-${s.id}`).flex_none().h(30).px(12).gap(8).items_center().rounded(10).cursor_pointer().hover((x) => x.bg(C.rail))
      .on_click(() => { run("space.select", { id: s.id }); page("terminals"); })
      .child(div().flex_1().min_w(0).truncate().text_size(14).child(hidden(s.name, "project", isPrivate())))
      .children(all.filter((a) => a.space === s.id).slice(0, 6).map((a) => div().size(8).flex_none().rounded(4).bg(DOT[cardOf(a, list[a.address])])));
    return v_flex().size_full().min_h(0).px(8).pt(8).gap(3).bg(C.ink).text_color(C.light)
      .child(nav("board", "Board", waiting))
      .child(nav("terminals", "Terminals", 0))
      .child(div().flex_none().px(12).pt(16).pb(4).text_size(12.5).text_color(C.faint).child("Projects"))
      .child(v_flex().id("lumify-projects").flex_1().min_h(0).overflow_y_scrollbar().children(spaces().map(space)));
  }
}

export class Foot {
  render() {
    return h_flex().size_full().px(10).pb(10).gap(8).items_end().bg(C.ink)
      .child(h_flex().id("lumify-new").flex_1().h(44).items_center().justify_center().gap(8).rounded(14).bg(C.crimson).text_color(C.card).text_size(14.5).font_semibold().cursor_pointer()
        .hover((s) => s.opacity(0.9)).on_click(() => openOverlay({ mod: "lumiherd-new-menu", kind: "popup", width: 340, height: 640, props: { computer: true } }))
        .child(svg("mods/lumiherd-footer/plus.svg").size(14)).child("New agent"))
      .child(h_flex().id("lumify-settings").size(44).flex_none().items_center().justify_center().rounded(14).bg(C.rail).text_color(C.light).tooltip("Settings").cursor_pointer()
        .hover((s) => s.opacity(0.85)).on_click(() => run("app.settings", { section: "look" })).child(svg("mods/lumiherd-footer/settings.svg").size(17)));
  }
}
