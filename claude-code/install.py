#!/usr/bin/env python3
"""Installs this folder's Claude Code mods (tool-fold) for every session on this computer.

Usage: install.py   (pasang.sh and pasang.ps1 run it)

Each mod folder beside this script is copied to ~/.claude/mods/<mod>, and that path is
added to CLAUDE_CODE_PLUGIN_DIRS in the "env" block of ~/.claude/settings.json, which
Claude Code loads at start as a --plugin-dir. A path already listed is left alone, and
so is everything else in the file. Without ~/.claude (no Claude Code here) it does nothing.
Prints one line per mod it installed.
"""
import json
import os
import shutil
import sys

KEY = "CLAUDE_CODE_PLUGIN_DIRS"


def same(a, b):
    full = lambda p: os.path.normcase(os.path.normpath(os.path.expanduser(p)))
    return full(a) == full(b)


def generated(folder, names):
    # The types Claude Code writes into a mod folder it loaded: the installed one has its own.
    return ["types"] if os.path.basename(folder) == ".claude-plugin" else []


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    claude = os.path.join(os.path.expanduser("~"), ".claude")
    if not os.path.isdir(claude):
        return
    mods = sorted(d for d in os.listdir(here) if os.path.isfile(os.path.join(here, d, ".claude-plugin", "plugin.json")))
    for mod in mods:
        shutil.copytree(os.path.join(here, mod), os.path.join(claude, "mods", mod), dirs_exist_ok=True, ignore=generated)
    settings = os.path.join(claude, "settings.json")
    try:
        with open(settings, encoding="utf-8-sig") as f:
            data = json.load(f)
    except FileNotFoundError:
        data = {}
    except ValueError:
        sys.exit(f"{settings} is not valid JSON: add {KEY} to its env block by hand")
    if not isinstance(data, dict) or not isinstance(data.get("env", {}), dict):
        sys.exit(f"{settings} has no usable env block: add {KEY} to it by hand")
    listed = [p for p in str(data.get("env", {}).get(KEY, "")).split(os.pathsep) if p]
    new = [f"~/.claude/mods/{mod}" for mod in mods if not any(same(p, f"~/.claude/mods/{mod}") for p in listed)]
    if new:
        data.setdefault("env", {})[KEY] = os.pathsep.join(listed + new)
        with open(settings, "w", encoding="utf-8", newline="\n") as f:
            f.write(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    for mod in mods:
        print(f"Claude Code mod {mod} installed in {os.path.join(claude, 'mods', mod)}" + (" (new sessions load it)" if new else ""))


if __name__ == "__main__":
    main()
