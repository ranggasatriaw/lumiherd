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

## Scheduled agents (researched 2026-12-10)

Source: [herdr-automations](https://github.com/DnzzL/herdr-automations) (MIT).

- **Automations panel.** A prompt on a cron line: at its hour an agent starts in
  a fresh worktree of a repo (`auto/<name>-<time>`) and leaves a branch to
  review. Install it as it is instead of rebuilding it: its Go binary (a service
  at login, `backend: hc`) schedules, its `app/mods/automations` mod draws the
  panel (an inbox of finished runs, run now, pause, a form with the next runs).
  Lumiherd's part: a block in `panel-body`, a button in `lumiherd-tabs`, a switch
  in Options, a Help topic. Try it on the Mac with one real automation first;
  Windows is community-supported there. Runs spend the weekly limits unattended
  and their worktrees pile up until `herdr-automations cleanup`.

## Smaller items

- `codex.sh` on Windows.
