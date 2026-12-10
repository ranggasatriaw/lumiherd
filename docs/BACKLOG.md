# Backlog

Ideas not yet started, roughly smallest first in each section. Take one through
brainstorming before building it; remove it here once it ships. Look first in
the mods already installed (Branch PR, Herdr-Roundup, better-*, Herdr's own):
some of these ideas are there already.

## From T3 Code and Orca (researched 2026-12-03)

Sources: [T3 Code](https://github.com/pingdotgg/t3code), [Orca](https://github.com/stablyai/orca).

- **Jump anywhere** (Orca). The switcher covers agents. Herdr's own `picker` mod
  ("Go to a tab", `mod.open picker`, the Main layout's search button) already
  lists spaces and tabs: check that it covers every machine, then open it from
  Lumiherd (palette, a shortcut) instead of building one.
- **Diff panel with line notes** (both). A right-panel view of the diff in the
  agent's worktree; click a line, write a note, send the notes to the agent as one
  prompt. Files can already send a whole file's `@path` to the agent, not lines.

Left out: sending PR failures back to the agent (the PRs panel, Branch PR,
already has Fix with agent for a failed check and Send to agent for unresolved
review threads); a new-worktree button and handing off to another agent (agents
already make worktrees and call Codex or GLM for second opinions themselves); a
phone notification when an agent needs you (Lumi Assist covers it); a chat UI in
place of the terminal (a lot to build, and it would read the agent's logs, so
it lags the terminal and shows only finished messages; answering the agent's
dialogs through it is fragile; flockbook, which does this, has no helper for
Windows); bringing Claude Desktop's sessions over (`/desktop` moves a terminal
session there, and the New menu resumes the ones started there); a browser
design mode, Slack and Linear bots and phone emulators, which are outside what
Herdr mods are for.

## Smaller items

- `codex.sh` on Windows.
