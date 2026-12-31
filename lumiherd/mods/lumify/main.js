// Lumify: a board to watch agents from above. Its layout (layouts/lumify.json) has a
// copy of this mod per block, each drawing the part its props name:
import { View } from "gpui-kit";
import { props, window } from "herdr";
import { v_flex } from "gpui-base";
import { C, board, title, empty, tabs } from "./ui.js";
import { Brand, Rail, Foot } from "./rail.js";
import { Header } from "./header.js";

class Blank { constructor(label, text) { this.label = label; this.text = text; } render() { return v_flex().size_full().text_color(C.ink).child(title(this.label())).child(empty(this.text)); } }
const PARTS = {
  brand: Brand, rail: Rail, foot: Foot, header: Header,
  needs: () => new Blank(() => `Needs you ${board().needs.length}`, "Nobody is waiting for you."),
  working: () => new Blank(() => `Working ${board().working.length}`, "Nobody is working."),
  results: () => new Blank(() => `Finished ${board().finished.length}`, "Nothing finished yet."),
};

export default class Lumify extends View {
  init(_props, cx) {
    const Part = PARTS[props()?.part] ?? Rail;
    this.part = Part.prototype?.render ? new Part() : Part();
    this.part.init?.(cx);
    cx.timer.every(30000, (cx) => { if (window()?.visible) cx.notify(); }); // the "4m"s move on
  }

  render(cx) {
    return this.part.render(cx);
  }
}
