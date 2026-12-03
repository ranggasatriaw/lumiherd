# Backlog

Ideas not yet started, roughly smallest first in each section. Take one through
brainstorming before building it; remove it here once it ships.

## From T3 Code and Orca (researched 2026-12-03)

Sources: [T3 Code](https://github.com/pingdotgg/t3code), [Orca](https://github.com/stablyai/orca).

- **Send PR failures back to the agent** (Orca's Git integration). Actions already
  reads the PR: a "Fix checks" / "Send review" button that takes the failing
  checks (`gh pr checks`) and review comments and sends them to the space's agent
  with `hc send`.
- **New worktree with an agent in one step** (Orca's create dialog: branch, source,
  agent; T3's worktree per thread). "New worktree…" in the + menu: make the
  worktree from a chosen branch and open an agent in it.
- **Diff panel with line notes** (both). A right-panel view of the diff in the
  agent's worktree; click a line, write a note, send the notes to the agent as one
  prompt.
- **Hand off to another agent** (T3: Claude hands a task to Codex). The Hand off
  dialog moves work to another space; add a choice of agent (Codex, GLM through
  omp), with the same brief.
- **Phone notification when an agent needs you** (both have phone apps). Lumi Pet
  already knows "needs you"; push it through ntfy or Telegram. Needs an outside
  service: Rangga decides which.
- **Jump anywhere** (Orca). The switcher covers agents; extend it to spaces and
  tabs on every machine.

Left out: a chat UI in place of the terminal, a browser design mode, Slack and
Linear bots, phone emulators. Outside what Herdr mods are for.

## Smaller items

- Actions follow the focused terminal's folder, so a worktree gets Update branch
  (today it is always the space's folder).
- Tasks: the active step's mark takes the card's state color, not always violet.
- `codex.sh` on Windows.
- Claude status line on Windows: `mv` over `claude.json` sometimes fails and leaves
  `claude.json.<pid>` files in `~/.cache/lumiherd/usage`.
- Report the copy-on-select bug to Herdr.
