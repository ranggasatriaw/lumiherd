#!/bin/sh
# Copies Lumiherd (layout + mods) into the Herdr app's home. Herdr reloads them live.
set -eu
src="$(cd "$(dirname "$0")" && pwd)/lumiherd"
home="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
# The small shell under the right panel shows the terminal named lumi-shell. Herdr drops a
# terminal block whose terminal is gone, so start it first. It runs a loop: `exit` gives a new shell.
command -v hc >/dev/null 2>&1 && { hc get lumi-shell >/dev/null 2>&1 \
  || hc run --bg --no-notify --no-parent --keep --name lumi-shell --cwd "$HOME" -- /bin/sh -c 'while :; do "${SHELL:-/bin/zsh}" -l; done' >/dev/null; }
rsync -a "$src/mods/" "$home/mods/"
rsync -a "$src/layouts/" "$home/layouts/"
# Imul, Lumi's little robot, as the agents' icon (a helmet colour per agent). Its
# programs.json goes in when there is none; into one already there only the programs
# it lacks are added: an entry of your own is never replaced.
mkdir -p "$home/imul" && cp "$src"/imul/*.png "$home/imul/"
if [ -e "$home/programs.json" ]; then
  py=$(command -v python3 || command -v python) && "$py" - "$src/imul/programs.json" "$home/programs.json" <<'PY'
import json, sys
ours = json.load(open(sys.argv[1]))["programs"]
try:
    mine = json.load(open(sys.argv[2], encoding="utf-8-sig"))
except Exception:
    sys.exit()
progs = mine.setdefault("programs", {})
new = {k: v for k, v in ours.items() if k not in progs}
if new:
    progs.update(new)
    open(sys.argv[2], "w").write(json.dumps(mine, indent=2) + "\n")
PY
else
  cp "$src/imul/programs.json" "$home/programs.json"
fi
# The brand row's picture (Lumi), when you haven't put one of your own.
mkdir -p "$home/brand" && { [ -e "$home/brand/lumiherd.png" ] || cp "$src/brand/lumiherd.png" "$home/brand/lumiherd.png"; }
for m in "$src"/mods/*/; do herdr-app check "$home/mods/$(basename "$m")" >/dev/null 2>&1 || echo "check failed: $(basename "$m")"; done
# The Files panel is Herdr-Roundup's (github.com/carstenlucke/herdr-roundup): its mods are not in this repo.
for m in roundup-files roundup-preview better-changes; do [ -d "$home/mods/$m" ] || echo "missing $m: the Files/Changes panels need Herdr-Roundup's mods/$m (roundup-*) or munza/herdr-mods' (better-changes) in $home/mods"; done
# Claude Code's own mods (tool-fold: tool calls that open and close), for every session.
py=$(command -v python3 || command -v python) && "$py" "$(dirname "$src")/claude-code/install.py" || echo "claude-code mods not installed"
echo "Lumiherd installed in $home (switch: herdr-app do layout.switch '{\"name\":\"lumiherd\"}')"
