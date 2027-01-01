// A picture over the whole window. A click anywhere or Esc closes it.
import { div, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { closeOverlay, openOverlay, props } from "herdr";
import { isPrivate } from "./ui.js";

export const enlarge = (path) => openOverlay({ mod: "lumify", kind: "dialog", frame: "none", width: 0.94, height: 0.94, props: { part: "picture", path } });

export class Picture {
  render() {
    const { path, overlay } = props();
    return h_flex().id("lumify-picture").size_full().items_center().justify_center().cursor_pointer().on_click(() => closeOverlay(overlay))
      .child(isPrivate() ? div() : image(path).size_full());
  }
}
