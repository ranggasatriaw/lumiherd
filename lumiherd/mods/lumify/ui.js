// What Lumify's parts share: colours, buttons, names (privacy mode swaps them), the
// agents of each card, and choosing one.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, terminals, focused, layout, run, shared, setShared, window } from "herdr";
import { agentTask } from "./agent-name.js";
import { cards, mark } from "./board.js";
import { hidden } from "./facts.js";
import { partsOf } from "./pr-facts.js";

export const C = {
  ink: "#17141b", board: "#ebe8ed", card: "#ffffff", amber: "#ffb52e", blue: "#4da3f5", crimson: "#e2263f",
  soft: "#514a5a", line: "#e3dfe6", amberLine: "#c98200", rest: "#dcd7e0", idle: "#6c6476",
  light: "#f4f1f6", quiet: "#cfc9d6", faint: "#a49dad", rail: "#2c2733",
};

// Behind a pull request's state, by its tone (facts.js prLine).
export const TONE = { good: "#cdeed6", bad: "#ffd3d6", wait: C.board, plain: C.board };

// A dot per agent, by the card it's in.
export const DOT = { needs: C.amber, working: C.blue, finished: C.card, idle: C.idle };

export const find = (n, id) => (!n ? null : n.id === id ? n : (n.children ?? []).map((c) => find(c, id)).find(Boolean) ?? null);
export const showing = (stack) => find(layout(), stack)?.active ?? null;
export const isPrivate = () => Boolean(shared("lumiherd.private"));
export const stop = (_e, cx) => cx.stop_propagation();
export const HERE = () => ({ macos: "This Mac", windows: "This PC" })[window()?.platform] ?? "This computer";
export const machineOf = (address) => (address.includes("/") ? address.split("/")[0] : "");

// The tab's name when someone gave it one, else what its session is about.
const AUTO = /^(\d+|tb?[0-9a-z]+)$/;
export function realName(a) {
  const tab = a.tab_name && !AUTO.test(a.tab_name) && a.tab_name !== a.program?.name ? a.tab_name : "";
  return tab || agentTask(a, terminals().find((t) => t.address === a.address)?.cwd) || a.program?.name || "Agent";
}
export const nameOf = (a) => hidden(realName(a), "agent", isPrivate());
export const projectOf = (a) => hidden(a.space_name, "project", isPrivate());
export const textOf = (s) => hidden(s, "text", isPrivate());

export function ago(ms) {
  if (!ms) return "";
  const s = Math.max(0, (Date.now() - ms) / 1000);
  return s < 60 ? "now" : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
}

export const ended = () => shared("lumify.ended") ?? {};
// What the collector found out about an agent (collect.js).
export const factsOf = (address) => (shared("lumify.agents") ?? {})[address] ?? {};
// The question it asks in its terminal (ask.js), when it's one that can be answered here.
export const askOf = (a) => (a.status === "blocked" && (shared("lumify.asks") ?? {})[a.address]) || null;
export const everywhere = () => cards(agents(), ended());
// The Board's agents: of the computer the header picked, or all.
export function board() {
  const m = shared("lumify.machine") ?? null;
  return cards(agents().filter((a) => m === null || machineOf(a.address) === m), ended());
}

export const when = (a) => ago(ended()[a.address]?.at ?? a.since);
export const prText = (pr) => `PR #${pr.number} · ${pr.checks || pr.label.toLowerCase()}`;
export function refOf(ref) {
  const [repo, number] = ref.split(" ");
  return `${hidden(repo, "project", isPrivate())} ${number}`;
}
// Shows a pull request in the big card (pr-card.js).
export function openPr({ url, title = null, label = null, tone = null }) {
  const at = partsOf(url);
  setShared("lumify.pr", { url, title, ref: `${at.repo} #${at.number}`, label, tone });
  run("layout.select", { stack: "agent-body", child: "pr" });
}
export function move(a, place) {
  setShared("lumify.ended", mark(ended(), a, place, Date.now()));
  // Marked unread from Idle, its reply may never have been read.
  if (place === "needs") setShared("lumify.read", { address: a.address, at: Date.now() });
}

// The agent card's. Its Terminal shows Herdr's chosen agent, so then it's that one.
export function selected() {
  const all = agents(), at = (showing("agent-body") === "terminal" && focused()?.agent) || shared("lumify.selected");
  const b = board();
  return all.find((a) => a.address === at) ?? b.needs[0] ?? b.working[0] ?? b.finished[0] ?? b.idle[0] ?? null;
}
// Reading an agent's Summary leaves Herdr's own focus where it is.
export function select(address) {
  setShared("lumify.selected", address);
  setShared("lumify.read", { address, at: Date.now() });
  run("layout.select", { stack: "agent-body", child: "summary" });
}
export function openTerminal(address) {
  setShared("lumify.selected", address);
  if (focused()?.agent !== address) run("agent.focus", { terminal: address });
  run("layout.select", { stack: "agent-body", child: "terminal" });
}

export const button = (id, label, onClick, { bg = C.ink, fg = C.card } = {}) => h_flex().id(id).flex_none().h(34).px(14).items_center().rounded(11)
  .bg(bg).text_color(fg).text_size(13).font_semibold().cursor_pointer().hover((s) => s.opacity(0.85)).on_mouse_down("left", stop).on_click(onClick).child(label);
export const link = (id, label, onClick) => h_flex().id(id).flex_none().h(34).px(6).items_center().text_size(13).font_semibold().underline()
  .cursor_pointer().hover((s) => s.opacity(0.7)).on_mouse_down("left", stop).on_click(onClick).child(label);
export const icon = (id, path, tip, onClick, color = C.quiet) => h_flex().id(id).size(28).flex_none().items_center().justify_center().rounded(8).tooltip(tip)
  .text_color(color).cursor_pointer().hover((s) => s.bg(C.rail)).on_mouse_down("left", stop).on_click(onClick).child(svg(path).size(15));

// Two or three choices beside each other, the picked one filled.
export const tabs = (id, items, picked, onPick) => h_flex().gap(3).children(items.map(([key, label]) => h_flex().id(`${id}-${key}`).flex_none().h(34).px(12).items_center().rounded(11)
  .bg(picked === key ? C.board : C.card).font_bold().text_size(15).cursor_pointer().hover((s) => s.bg(C.board)).on_click((_e, cx) => onPick(key, cx)).child(label)));

export const title = (label) => div().flex_none().px(18).pt(14).pb(8).text_size(17).font_bold().child(label);
export const empty = (label) => div().px(18).py(6).text_size(14).child(label);

// Windows and Linux draw no window buttons over a layout without a title bar.
export function windowButtons(color) {
  const w = window();
  if (!w?.buttons) return [];
  const b = (name, path) => h_flex().id(`win-${name}`).size(30).flex_none().items_center().justify_center().rounded(8).text_color(color)
    .hover((s) => s.opacity(0.6)).on_mouse_down("left", stop).on_click(() => run(`window.${name}`)).child(svg(`mods/lumiherd-tabs/${path}.svg`).size(16));
  return [b("minimize", "win-min"), b("maximize", w.maximized ? "win-restore" : "win-max"), b("close", "win-close")];
}
