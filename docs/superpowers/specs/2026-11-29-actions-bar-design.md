# Actions bar

## Intent

Rangga types the same commands into the small shell (`lumi-shell`, under the
side panel) over and over: update a PR's branch, pull, push, run `check.sh` or
`pasang.sh`, clean up after a merge. The shell is one terminal per computer, not
per space, so after switching spaces it is still in the last folder. The
actions bar turns those commands into one click each, always run in the shown
space's folder, and shows when the shell is in another folder.

## Goals

- A block `actions` (mod `lumiherd-actions`) between `panel-body` and
  `panel-shell`, its height fitted to its contents (one or two rows).
- Every button types a command into `lumi-shell` on the space's computer, so
  its output shows there and works on Hyperion with that computer's own login.
- Buttons that match the state of the space's branch, and the project's own
  scripts, found without configuration.

## Non-goals

- Changing the shell's folder by itself on a space switch (Rangga chose the
  middle way: a `cd here` button, nothing automatic).
- An "install on every computer" button, open in editor, user-configured
  buttons. Later, if wanted.

## Anti-goals

- Typing into a shell while Rangga has a half-typed line (`hc send` waits for
  an unfinished draft), or into a program running in it (only when the shell's
  program is the shell itself).
- Deleting anything without a confirm.

## Contents

Row 1, git and PR, each only when it applies:

| Label | When | Command |
|---|---|---|
| `cd here` | shell's cwd is not the space's folder | `cd '<folder>'` |
| `#31 behind main` | (status text, not a button) | |
| `Update branch` | the branch's PR is `BEHIND` | `gh pr update-branch <n>` |
| `Pull` | the branch is behind its upstream | `git pull` |
| `Push` | commits not pushed (no upstream: `-u origin <branch>`) | `git push` |
| `Create PR` | the branch isn't the default one and has no PR | `gh pr create --web` |
| `Clean up` | the branch's PR is merged; asks first ("Switch to main, pull, delete this branch") | `git switch <default> && git pull && git branch -d <branch>` |

Row 2, the project's scripts: `*.sh` at the repo root (POSIX shells) or
`*.ps1` (PowerShell), `package.json` scripts as `npm:<name>`, and `Makefile`
targets as `make:<name>`.

## How

- The space and its folder, machine and branch: `spaces()` (active). The shell:
  the `terminals()` entry named `lumi-shell` on that machine (`hyperion/t2`),
  with its `cwd` and program.
- Commands are prefixed with `cd '<folder>' && ` (PowerShell: `; `) unless the
  shell is already there, and sent with `hc send <address> <text>`.
- Git state (upstream, ahead/behind, default branch, root files): `git` through
  `exec(..., {on: machine})`; no sh needed.
- PR state: `gh pr view <branch> --repo <slug> --json number,state,mergeStateStatus`
  run on the computer Herdr runs on (gh over SSH on Windows looks signed out).
- Privacy mode: the status text shows no folder; branch and PR number are fine.
- Options: a switch (`DEFAULTS`, `PANEL_ITEMS`); Help: a topic.

## Approaches

1. **Auto-`cd` on space switch.** Least clicking, but types into the shell
   without Rangga asking. Not picked.
2. **One shell per space.** Would rewrite the layout on every switch. Not picked.
3. **Leave the shell; buttons `cd` first, plus a `cd here` button** (picked):
   nothing is typed unless Rangga clicks, and the bar shows when the shell is
   elsewhere.

## Left to the builder

Refresh timing (on space switch and after a button's command finishes), how
the bar looks within the theme, script ordering.
