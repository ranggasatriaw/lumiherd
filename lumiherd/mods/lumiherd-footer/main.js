import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
// Lumiherd's clone of the shipped workspace-chrome: the brand row also has privacy, search and
// Lumiherd help & options (the ? button); the footer has Settings and Add machine.
import { theme, run, props, window, shared, setShared, updates, layout, openOverlay, exec, appHome } from "herdr";
// Whether a file is there: `test -f`, or on Windows (no `test`) PowerShell's Test-Path.
const isFile = (path) => (window()?.platform === "windows"
  ? exec("powershell", ["-NoProfile", "-Command", `if (Test-Path -LiteralPath '${path.replace(/'/g, "''")}') { exit 0 } else { exit 1 }`])
  : exec("test", ["-f", path])).then((r) => r?.code === 0, () => false);

// A personal brand icon, kept out of this repo: brand/lumiherd.png in the Herdr home (a square PNG).
// Without it the brand row shows Herdr's own logo.
const BRAND = "brand/lumiherd.png";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// To the rail (on macOS wide enough for the traffic lights), or back to the width it had.
function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  // Mods edited before the rail went by width still read the flag.
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 268) : window()?.platform === "macos" ? 76 : 44 });
}

export default class WorkspaceChrome extends View {
  init(_props, cx) {
    this.brand = null;
    isFile(`${appHome()}/${BRAND}`).then((yes) => { this.brand = yes ? BRAND : null; cx.notify(); });
  }

  button(id, label, action, tip) {
    const t = theme();
    return div().id(id).when(Boolean(tip), (el) => el.tooltip(tip)).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action).child(label);
  }
  render() {
    const t = theme();
    const collapsed = narrow();
    if (props()?.footer) {
      const row = (id, icon, label, dim, action) => h_flex().id(id).h(28).px(8).gap(9).items_center().rounded(8)
        .text_color(dim ? t.dim : t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
        .on_click(action).child(svg(`mods/lumiherd-footer/${icon}.svg`).size(14))
        .when(!collapsed, el => el.child(label));
      return v_flex().size_full().bg(t.chrome).border_t(1).border_color(t.border).px(8).pt(4).pb(8).text_size(13)
        .child(row("settings", "settings", "Settings", false, () => run("app.settings"))
          .when(Boolean(updates().app.ready), el => el.child(div().size(6).rounded_full().bg(t.accent))))
        .child(row("machine", "plus", "Add machine", true, () => run("mod.open", { name: "machine-add" })));
    }
    return h_flex().size_full().bg(t.chrome).pl(collapsed ? 6 : 14).pr(10).gap(4).items_center().text_size(13.5)
      .when(window()?.platform === "macos" && !collapsed, el => el.pl(76))
      .when(!collapsed, el => el.child(h_flex().flex_1().gap(8).items_center().child(image(this.brand ?? "frame/welcome/herdr.png").size(20).rounded(5)).child(div().font_semibold().text_color(t.foreground).child("Lumiherd"))))
      // Privacy for screen shares: names become aliases across Lumiherd (lumiherd.private).
      .when(!collapsed, el => el.child(this.button("privacy", svg(`mods/lumiherd-footer/${shared("lumiherd.private") ? "eye-off" : "eye"}.svg`).size(15)
        .when(Boolean(shared("lumiherd.private")), (x) => x.text_color(theme().ansi3)), () => setShared("lumiherd.private", !shared("lumiherd.private")))))
      .when(!collapsed, el => el.child(this.button("search", svg("mods/lumiherd-footer/search.svg").size(15), () => run("mod.open", { name: "picker" }))))
      // Lumiherd's help and options (lumiherd-options): Herdr's Settings has no room for a mod's.
      .when(!collapsed, el => el.child(this.button("lumiherd-options", svg("mods/lumiherd-footer/circle-help.svg").size(15),
        () => openOverlay({ mod: "lumiherd-options", kind: "dialog", width: 740, height: 600 }), "Lumiherd help & options")))
      // On the macOS rail the traffic lights fill the row; the agents list's » unfolds it.
      .when(!(collapsed && window()?.platform === "macos"), el => el.child(this.button("sidebar-toggle", svg("mods/lumiherd-footer/sidebar.svg").size(15), toggleSidebar)));
  }
}
