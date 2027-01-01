// Lumify: a board to watch agents from above, beside Lumiherd. Its layout
// (layouts/lumify.json) has a copy of this mod per block, each drawing the part its
// props name ("picture" is an overlay's). collect.js gathers what the cards show,
// board.js decides which card an agent is in.
import { View } from "gpui-kit";
import { props, window } from "herdr";
import { Brand, Rail, Foot } from "./rail.js";
import { Header } from "./header.js";
import { Needs } from "./needs.js";
import { Working } from "./working.js";
import { Results } from "./results.js";
import { Prs } from "./prs.js";
import { PrCard } from "./pr-card.js";
import { Picture } from "./picture.js";
import { AgentHead, Summary } from "./agent.js";
import { TabBar } from "./tabs.js";

const PARTS = { brand: Brand, rail: Rail, foot: Foot, header: Header, needs: Needs, working: Working, results: Results, prs: Prs, pr: PrCard, picture: Picture, "agent-head": AgentHead, summary: Summary, tabs: TabBar };

export default class Lumify extends View {
  init(_props, cx) {
    this.part = new (PARTS[props()?.part] ?? Rail)();
    this.part.init?.(cx);
    cx.timer.every(30000, (cx) => { if (window()?.visible) cx.notify(); }); // the "4m"s move on
  }

  render(cx) {
    return this.part.render(cx);
  }
}
