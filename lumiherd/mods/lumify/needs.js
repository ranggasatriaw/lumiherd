// Needs you: agents waiting for an answer in their terminal (blocked), then turns that
// ended with a question or were marked unread. The oldest first.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { C, title, empty, button, link, board, factsOf, nameOf, projectOf, textOf, askOf, when, prText, move, select, openTerminal } from "./ui.js";
import { ending } from "./board.js";

export class Needs {
  render() {
    const list = board().needs;
    return v_flex().size_full().min_h(0).text_color(C.ink).child(title(`Needs you ${list.length}`))
      .when(!list.length, (el) => el.child(empty("Nobody is waiting for you.")))
      .when(list.length > 0, (el) => el.child(v_flex().id("needs-list").flex_1().min_h(0).overflow_y_scrollbar().px(18).pb(14).gap(12).children(list.map((a) => this.item(a)))));
  }

  item(a) {
    const f = factsOf(a.address), blocked = a.status === "blocked", asked = askOf(a);
    const ask = asked ? asked.question || "Send your answers?" : (!blocked && ending(f.reply)) || f.prompt || "";
    return v_flex().id(`need-${a.address}`).flex_none().pt(10).gap(5).border_t(1).border_color(C.amberLine)
      .child(h_flex().gap(12).items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(16).font_bold().child(nameOf(a)))
        .child(div().flex_none().max_w(190).truncate().text_size(13).child(`${projectOf(a)} · ${when(a)}`)))
      .when(Boolean(ask), (el) => el.child(div().max_h(66).overflow_hidden().whitespace_normal().text_size(14.5).line_height("22px").child(textOf(ask))))
      .when(Boolean(f.pr), (el) => el.child(div().text_size(13).child(prText(f.pr))))
      .child(h_flex().mt(4).gap(8).items_center()
        .child(button(`need-open-${a.address}`, "Open", () => (blocked && !asked ? openTerminal(a.address) : select(a.address))))
        .when(!blocked, (el) => el.child(link(`need-done-${a.address}`, "Mark as finished", () => move(a, "finished")))));
  }
}
