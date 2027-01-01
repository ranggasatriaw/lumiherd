// Lumify's modules with a pretend Herdr, for tests of the parts that talk to it: they're
// copied to a temporary folder where "herdr", "gpui-kit" and "gpui-base" are stubs.
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERDR = `
const H = globalThis.H;
export const exec = (cmd, args, opts = {}) => { H.ran.push([cmd, args, opts]); return Promise.resolve().then(() => H.exec(cmd, args, opts)); };
export const hc = (args) => { H.ran.push(["hc", args, {}]); return Promise.resolve().then(() => H.hc(args)); };
export const readTextFile = async (path) => H.files(path);
export const agents = () => H.agents, machines = () => H.machines, spaces = () => H.spaces, terminals = () => [];
export const shared = (k) => H.shared[k], setShared = (k, v) => { H.shared[k] = v; };
export const window = () => ({ visible: true, platform: "macos" }), layout = () => H.layout, focused = () => H.focused;
export const openOverlay = () => "", closeOverlay = () => {}, props = () => ({});
export const home = () => "/home/me", appHome = () => "/app", checking = () => false, settings = () => ({}), layoutOptions = () => H.options ?? {}, run = (...a) => { H.did?.push(a); };
`;
const KIT = `
const el = new Proxy(function () {}, { get: (_t, k) => (k === "when" ? (on, f) => (on && f(el), el) : () => el), apply: () => el });
export const div = () => el, image = () => el, svg = () => el, h_flex = () => el, v_flex = () => el;
export const TextView = { markdown: () => el }, Textarea = { new: () => el }, Input = { new: () => el };
export const TextareaState = { new: () => {
  const on = {}; let text = "";
  return { set_auto_grow() {}, value: () => text, set_value(v) { text = v; }, on: (k, f) => { on[k] = f; }, type(v) { text = v; on.change?.(); } };
} };
export const InputState = TextareaState;
`;

export async function lumify(file, state = {}) {
  globalThis.H = {
    ran: [], agents: [], machines: [{ name: null, layout: "ready" }], spaces: [], shared: {}, layout: null, focused: null,
    exec: () => ({ code: 1, stdout: "", stderr: "" }), hc: () => ({ code: 0, stdout: "", stderr: "" }), files: () => "source", ...state,
  };
  const dir = mkdtempSync(join(tmpdir(), "lumify-"));
  cpSync(fileURLToPath(new URL("../../lumiherd/mods/lumify", import.meta.url)), dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  for (const [name, text] of [["herdr", HERDR], ["gpui-kit", KIT], ["gpui-base", KIT]]) {
    mkdirSync(join(dir, "node_modules", name), { recursive: true });
    writeFileSync(join(dir, "node_modules", name, "package.json"), '{"type":"module","main":"index.js"}');
    writeFileSync(join(dir, "node_modules", name, "index.js"), text);
  }
  return { H: globalThis.H, ...(await import(pathToFileURL(join(dir, file)).href)) };
}

// A mod's cx: spawned work is awaited with done().
export function context() {
  const work = [];
  const cx = { notify() {}, spawn: (f) => { work.push(f(cx)); }, timer: { every() {} } };
  return { cx, done: async () => { while (work.length) await work.shift(); } };
}
