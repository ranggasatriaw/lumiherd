// The Board's top row: its name and, with agents on more than one computer, whose to show.
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, shared, setShared, window } from "herdr";
import { C, stop, machineOf, isPrivate, windowButtons } from "./ui.js";
import { hidden } from "./facts.js";

const HERE = { macos: "This Mac", windows: "This PC" };

export class Header {
  render() {
    const names = [...new Set(agents().map((a) => machineOf(a.address)))].sort();
    const at = shared("lumify.machine") ?? null;
    // The picked computer's last agent left: nothing would show, so back to all.
    if (at !== null && names.length && !names.includes(at)) setShared("lumify.machine", null);
    const pick = (key, label) => h_flex().id(`machine-${key}`).flex_none().h(32).px(12).items_center().rounded(10).text_size(13).font_semibold().cursor_pointer()
      .bg(at === key ? C.ink : C.card).text_color(at === key ? C.card : C.ink).on_click(() => setShared("lumify.machine", key)).child(label);
    return h_flex().size_full().gap(10).items_center().bg(C.board).text_color(C.ink)
      .child(div().flex_1().min_w(0).text_size(30).font_bold().child("Board"))
      .when(names.length > 1, (el) => el.child(h_flex().flex_none().p(3).rounded(13).bg(C.card).on_mouse_down("left", stop)
        .child(pick(null, "All")).children(names.map((n) => pick(n, n === "" ? HERE[window()?.platform] ?? "This computer" : hidden(n, "project", isPrivate()))))))
      .children(windowButtons(C.ink));
  }
}
