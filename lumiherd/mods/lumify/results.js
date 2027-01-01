// Finished: each ended turn with the picture it sent, what it says and its pull request.
import { div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { C, title, empty, button, link, board, factsOf, nameOf, projectOf, textOf, when, prText, move, select, isPrivate } from "./ui.js";
import { firstSentence } from "./board.js";
import { fit } from "./facts.js";
import { enlarge } from "./picture.js";

const plain = { bg: C.board, fg: C.ink };

export class Results {
  render() {
    const list = board().finished;
    return v_flex().size_full().min_h(0).text_color(C.ink).child(title(`Finished ${list.length}`))
      .when(!list.length, (el) => el.child(empty("Nothing finished yet.")))
      .when(list.length > 0, (el) => el.child(v_flex().id("results-list").flex_1().min_h(0).overflow_y_scrollbar().px(18).pb(14).gap(12).children(list.map((a) => this.item(a)))));
  }

  item(a) {
    const f = factsOf(a.address), said = firstSentence(f.reply) || f.prompt || "", id = a.address;
    // A tall picture shows its top.
    const thumb = f.picture && fit(f.picture, 150, f.picture.height > f.picture.width ? 300 : 100);
    return v_flex().id(`done-${id}`).flex_none().pt(12).gap(6).border_t(1).border_color(C.line)
      .child(h_flex().gap(14).items_start()
        .when(Boolean(f.picture) && !isPrivate(), (el) => el.child(div().id(`done-pic-${id}`).flex_none().w(150).max_h(100).overflow_hidden().rounded(10).tooltip("Show it larger").cursor_pointer().on_click(() => enlarge(f.picture.large)).child(image(f.picture.small).w(thumb.width).h(thumb.height).rounded(10))))
        .child(v_flex().flex_1().min_w(0).gap(3)
          .child(div().truncate().text_size(16).font_bold().child(nameOf(a)))
          .child(div().truncate().text_size(13).text_color(C.soft).child(`${projectOf(a)} · ${when(a)}`))
          .when(Boolean(said), (el) => el.child(div().max_h(63).overflow_hidden().whitespace_normal().text_size(14).line_height("21px").child(textOf(said))))
          .when(Boolean(f.pr), (el) => el.child(div().text_size(13).child(prText(f.pr))))))
      .child(h_flex().gap(8).items_center().flex_wrap()
        .when(Boolean(f.port), (el) => el.child(button(`page-${id}`, "Open page", (_e, cx) => cx.open_url(`http://localhost:${f.port}`))))
        .when(Boolean(f.pr), (el) => el.child(button(`pr-${id}`, "View PR", (_e, cx) => cx.open_url(f.pr.url), f.port ? plain : undefined)))
        .child(button(`read-${id}`, "Open", () => select(id), plain))
        .child(link(`seen-${id}`, "Mark as seen", () => move(a, "idle")))
        .child(link(`unread-${id}`, "Mark as unread", () => move(a, "needs"))));
  }
}
