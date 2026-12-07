# Backlog

Ideas not yet started, roughly smallest first in each section. Take one through
brainstorming before building it; remove it here once it ships.

## From T3 Code and Orca (researched 2026-12-03)

Sources: [T3 Code](https://github.com/pingdotgg/t3code), [Orca](https://github.com/stablyai/orca).

- **Send PR failures back to the agent** (Orca's Git integration). Actions already
  reads the PR: a "Fix checks" / "Send review" button that takes the failing
  checks (`gh pr checks`) and review comments and sends them to the space's agent
  with `hc send`.
- **Diff panel with line notes** (both). A right-panel view of the diff in the
  agent's worktree; click a line, write a note, send the notes to the agent as one
  prompt.
- **Phone notification when an agent needs you** (both have phone apps). Lumi Pet
  already knows "needs you"; push it through ntfy or Telegram. Needs an outside
  service: Rangga decides which.
- **Jump anywhere** (Orca). The switcher covers agents; extend it to spaces and
  tabs on every machine.

Left out: a new-worktree button and handing off to another agent (agents already
make worktrees and call Codex or GLM for second opinions themselves); a chat UI in
place of the terminal, a browser design mode, Slack and Linear bots and phone
emulators, which are outside what Herdr mods are for.

## Smaller items

- `codex.sh` on Windows.
