# Lumiherd

Run a fleet of coding agents and actually know what they're doing. Lumiherd
shows every project and every agent in one sidebar, with each agent's status,
model, context and where its work is going, and a Timeline of what happened,
prompt by prompt. Each agent's tasks show as it works through them, chats hand off
to become projects, expired agents clear to a token-saving recap in one click,
past sessions resume from one menu, local models start and stop in a click, and
every row is yours to customise.

![Lumiherd](preview.png)

Its six parts, each also shared on its own:

| | |
|---|---|
| ![Lumiherd Sidebar](previews/lumiherd-sidebar.png) **Sidebar:** every project and every agent, in one list | ![Lumiherd Launcher](previews/lumiherd-launcher.png) **Launcher:** start, resume, run local |
| **Tasks:** the agent's plan, step by step (plan-progress) | ![Lumiherd Timeline](previews/lumiherd-timeline.png) **Timeline:** what happened, prompt by prompt |
| ![Lumiherd Usage](previews/lumiherd-usage.png) **Usage:** your limits before you hit them | ![Lumiherd Switcher](previews/lumiherd-switcher.png) **Switcher:** Ctrl+Tab between agents |

## What you see

Left to right. All colours are theme names (`canvas`, `chrome`, `background`,
`raised`, `hover`, `selected`, `border`, `foreground`, `muted`, `dim`, `accent`,
`working`, `blocked`, `done`, `ansi1`–`ansi3`), so it follows any theme.

- **Sidebar**, 268px wide (44 to 480), on `chrome`. From top to bottom:
  - **Brand**, 46px: Herdr's own `workspace-chrome`. Drags the window.
  - **Spaces**, filling the rest of the height (`lumiherd`):
    - A filter row, 30px high: **All** and **Agents N** as 20px text tabs, the
      picked one on `raised`.
    - Each computer's header: "This computer", or a machine's name, with a
      monitor or server icon, a green connection dot, a fold chevron and a +.
    - Each project as a 30px row, its name in its own colour, then its
      badges: a GitHub or GitLab mark, the uncommitted count (`ansi3`), ↑ ahead
      (`ansi2`) and ↓ behind (`ansi1`), open pull requests (a PR icon and
      a count, red when your review is wanted), and on your own repos open
      issues and stars (an icon and a count each).
    - The open space is on `selected`, and worktrees sit under their checkout
      with a branch icon.
    - Under each project, its agents. Each has a status mark, the program's
      logo, the conversation's name, and below it in 11px `dim`: model · effort
      · context % · time since the last reply. Context is green under 50%,
      yellow from 50% and red from 80%.
    - Under each agent, a tree drawn with a 1.5px rail: subagents, background
      commands and scheduled prompts. Each has its icon, its name in `muted`,
      and its age or time.
    - Projects not open are listed under a folded **Parked** heading (11px,
      `dim`).
  - **Usage** (`lumiherd-usage`): one 29px row per service, as tall as its rows.
    Each row has the name in `muted`, the plan in a 10.5px badge (`raised`
    background, `accent` text), the reset time in `dim`, the used percentage
    coloured green, yellow or red, and a chevron.
  - **Footer**, 97px (`lumiherd-footer`): Settings, Lumiherd help & options, and
    Add machine, each 30px with a 14px icon.
- **Work column**, filling the rest:
  - **Tabs**, 42px (`lumiherd-tabs`, a copy of Herdr's own tab bar): the space's
    tabs as pills, each with its program's icon, status and a close ×, then a +.
    On the right are Files, Changes and PRs (Herdr-Roundup, Better Changes,
    Branch PR), plus the two Lumiherd adds, Timeline and Tasks. Each is a 14px icon and label, the open one on
    `selected`. Drags the window.
  - **Body**, 8px padding and gap:
    - **The active tab's panes:** cards with a 10px radius, a 1px `border` (or
      1px `accent` for the focused one) and Herdr's `pane` header, 30px, always
      shown.
    - **The side panel**, 368px (280 to 900), hidden until a panel button opens
      it. It's a stack of Files, Changes, PRs, Timeline (`lumiherd-prompts`) and
      Tasks (`lumiherd-tasks`), with the actions bar (`actions`,
      `lumiherd-actions`: buttons that type git, PR and script commands into the
      shell) and a small shell under it (`panel-shell`, a stack: the terminal
      named `lumi-shell` and, in a space on another machine, that machine's
      `lumi-shell` once the bar's Start shell has started one).
  - **Status bar**, 28px: Herdr's `workspace-status`.

**Tasks panel:**
- A 42px header: "Tasks", a count badge, then the agent's name.
- A card per task (plan-progress's bars for the agent's session): its title, a
  state chip (Working, Needs you, Error, Done), a 4px progress line with
  done/total, then every step with a mark (✓ ● ○ ✕ –). Waiting and working
  first.

**Timeline panel:**
- A 42px header: a picker, "Prompts 12 · Files 5 · Links 3", then the agent's
  name and "↓ 38k · context 418k".
- Files: a row per file the agent changed. Links: a row per link it gave (a
  PR, an artifact, a site), with what it is; a click opens it.
- Prompts newest first on a vertical line, a 10px dot each (filled `working`
  for the turn in progress).
- Each prompt is a card: number and time, the prompt on one line, then "done
  16:02 · 4m · ↓ 9.1k tokens · 3 files · 6 commands", then the reply's first
  sentence in `muted`.

## How it behaves

- **Agent status** (sidebar, tabs, Timeline):
  - **working:** a 12px spinner in `working`.
  - **blocked:** a 7px dot in `blocked`. The Agents view puts these under "Needs
    you".
  - **done:** a dot in `done`. It turns idle once someone has looked.
  - **idle:** no mark, and the name in `muted`.
- **Clicks in the sidebar:**
  - A project or agent focuses it. Double-click renames.
  - Right-click opens `lumiherd-menu`: pin, unpin, rename, Open folder, Hand
    off…, splits, close. A CLI's and a tab's menus have Open folder too.
  - Shift-click picks a range and Ctrl or Cmd-click picks one more. Right-click
    a picked row to act on all of them.
- **Right-click in a terminal** with a selection copies it (no menu); without
  one it opens `lumiherd-menu`. Shift+right-click is always the menu.
  - On a project's badges: the GitHub or GitLab mark opens the repo, the count opens
    Changes, ↑ pushes (click twice), ↓ pulls.
  - The + on a computer opens `lumiherd-new-menu`: start a CLI or an agent, resume
    a past chat, or start Pi on another model.
  - Pin an agent in a + (for Pi, a model): a little bot left of the + starts it
    in one click, on that device and all its spaces.
  - Clicking an agent's chip shows or hides what it started. Clicking a
    subagent opens it, Alt-click opens it in the side panel under an
    `lumiherd-panel` header, and × stops it.
- **Prompt cache:** an agent's details end in the cache's time left ("cache
  42m"), then a red "exp." once it has run out: clicked twice ("clear +
  recap"), it restarts the chat from a short summary. An agent's right-click
  menu has Clear + recap for any other time.
- **Keys:**
  - Ctrl+Tab opens `lumiherd-switcher`: agents, most recent first. Holding Ctrl,
    Tab and Shift+Tab move, and letting go of Ctrl opens the picked agent.
  - Ctrl+Shift+W and Ctrl+Shift+X (Cmd+Shift+W and Cmd+Shift+X on macOS) close
    the tab or pane, asking first through
    `lumiherd-close`, which says what ends.
- **Panel buttons** toggle the side panel. Timeline opens only from its own
  button: if anything else turns the panel to it, the tab bar puts the previous
  panel back.
- **Timeline:**
  - Click a card to read the whole prompt and the reply, rendered as Markdown.
  - While the agent works, its time and ↓ tokens are read from the CLI's own
    screen every 2s, so they match the CLI exactly.
- **Usage:** click a row to show every limit as a 3px bar, with its reset time.
  Click a limit to make it that row's headline and list it first; click it again
  for the fullest (`lumiherd.usageHeadline`, by service; a limit that's gone falls back).
  A row billed by use (one per computer) has `api-cost.py`'s cost from the transcripts
  instead: tabs for 30d, 2w, 1w, 1d (also the row's number) over bars by day, stacked by
  model, and each model's cost for the tab as the chart's key.
  The block resizes to fit.

## Built from

- **Layout `layouts/lumiherd.json`**, cloned from `main`. The root `row` has
  `titlebar: none`, `terminal_menu: "lumiherd-menu"`, a 1px `border` divider and
  `preview: layouts/lumiherd.svg`.
  - `sidebar` column: `brand` (workspace-chrome), `sidebar-lists` holding
    `spaces` (lumiherd), `usage` (lumiherd-usage), and `sidebar-footer`
    (lumiherd-footer, `props.footer: true`).
  - `work` column: `tabs` (lumiherd-tabs), `work-body` row, and `status`
    (workspace-status).
  - `work-body` row: `main` (`tab: active`, with a pane header from `pane`)
    and `panel`, a column holding the `panel-body` stack (files, changes, prs,
    prompts, tasks), the `actions` block (`lumiherd-actions`) and the
    `panel-shell` stack (the `shell-here` terminal block; `lumiherd-actions`
    adds `shell-there` for another machine's shell). The sidebar column
    holds a `pet` block (`lumi-pet`) above `usage`.
- **Mods**, all `"place": "none"`:
  - `lumiherd`: the sidebar. It also writes shared state the others read:
    `lumiherd.recentAgents`, `projects.pinned`, `projects.listed`,
    `lumiherd.contexts`, `lumiherd.folders` (where each agent says it works).
  - `lumiherd-usage`, `lumiherd-footer`, `lumiherd-tabs`.
  - `lumiherd-prompts` (with `prompts.py`), `lumiherd-tasks`, and `lumi-pet`
    (with its pictures and `make-animation.py`).
  - Overlays: `lumiherd-menu`, `lumiherd-new-menu` (with `resume.sh`),
    `lumiherd-switcher`, `lumiherd-close`, `lumiherd-rename`, `lumiherd-handoff`,
    `lumiherd-server-stop`, `lumiherd-panel`.
  - `lumiherd-options`: the Help and Options overlay. Its `setup.sh` turns the
    pieces outside Herdr on and off.
- **Shipped mods used:** `workspace-chrome`, `workspace-status`, `pane`,
  `files`, `changes`, `picker`, `machine-add`, `worktree`, `new-menu`, plus
  Herdr's `icons/` for agent logos.
- **herdr API:**
  - Reading state: `spaces`, `agents`, `terminals`, `panes`, `focused`,
    `layout`, `machines`, `knownAgents`, `themes`.
  - Commands through `run`: `layout.select` / `show` / `hide` / `resize` /
    `set`, `pane.focus`, `tab.new`, `space.new`, `agent.focus`, `terminal.peek`.
  - The rest: `openOverlay`, `closeOverlay`, `notify`, `shared` / `setShared`,
    `readTextFile`, `writeTextFile`, `watchFolder`, `nextCommand`, and `exec`
    and `hc` (`read`, `send`, `kill`, `run`).
- **Programs:**
  - `sh` runs the scripts. `git` reads status and fetches every 5 minutes.
  - `gh` (GitHub) or `glab` (GitLab) counts open PRs or MRs, if installed. `jq` is used by the scripts.
  - Python 3 runs the Timeline reader and the agents' details (claude-info.py, omp-info.py). `ps`, `curl` (local
    model servers) and `kill` are used too.
- **Outside Herdr**, turned on from Options:
  - The sidebar copies `handoff.sh` and `resume.sh` to `~/.local/share/lumiherd`.
- **Art:** lucide-style 24px stroke icons (bot, subagent, cpu, clock, github,
  pull-request, log, sync, timeline, handoff) and `qwen.svg`.

## Lumify, the second layout
A board to see agents from above instead of watching their terminals. Switch with
the layout picker in Herdr's Settings or `herdr-app do layout.switch '{"name":"lumify"}'`;
the panel icon beside its name goes back to Lumiherd.

- **Needs you:** agents Herdr says are blocked, then turns whose reply ended with a
  question or that you marked unread.
- **Working | Idle:** the current plan-progress step of each, else your last prompt. With
  nobody working it shows the idle ones.
- **Finished:** the picture it sent, the reply's first sentence, its pull request, and its
  page when a dev server runs in its folder (not on Windows).
- **Pull requests:** your open ones in the open spaces' repos. A click shows one in the
  big card (`pr-card.js`): its checks with why a failed one failed, its files with their
  changes, its preview page (a preview deployment on GitHub, a hosting bot's comment, else
  the dev server in its folder) and the button that fits its state: Merge, Update branch,
  Ask agent to fix or Mark as ready. Merge takes two clicks and passes the commit that was
  shown to gh, which refuses when there are newer ones.
- **The agent card:** Summary (picture, reply, steps, a box to write to it) or its real
  Terminal. Only opening the terminal makes Herdr count an agent as looked at. A click on
  a picture shows it over the whole window.
- **Questions:** when Claude Code asks with options (AskUserQuestion), the Summary shows
  them as buttons. The question is only on the terminal's screen until it's answered, so
  `ask.js` reads it there (`hc read`) and `ask-card.js` presses the dialog's own keys
  (`hc keys`), after looking that it still asks the same. Anything it can't read, permission
  prompts, other CLIs and privacy mode get "Answer it in its terminal". A Claude Code update
  that draws the dialog differently ends up there too: then `ask.js` needs a look.
- **Settings:** the gear beside New agent opens Herdr's Settings › Look, where the layout's
  own `options` (Pull requests, Usage, Lumi) are.

Shared keys: `lumify.ended` (the turns that ended and where each is), `lumify.agents` and
`lumify.prs` (what the cards show), `lumify.asks` (the questions), `lumify.pr` (the pull request in the big card),
`lumify.prsAsk` (when one was changed here), `lumify.selected`, `lumify.machine`, `lumify.read`.
It uses `claude-info.py` and `prompts.py` from Lumiherd's mods, the `lumiherd-usage` and
`lumi-pet` blocks, and Lumiherd's New agent and close dialogs. It runs only while its layout
is shown: what finishes in Lumiherd appears if Herdr still says `done`.

## Watch out

- On macOS, merge `keys.macos.json` instead (Cmd where macOS expects it); Ctrl+Tab stays, since macOS keeps Cmd+Tab for switching apps.

- Every mod is `"place": "none"`: nothing shows without the layout, and
  `terminal_menu` must name `lumiherd-menu`.
- `layout.set` resets what the person set in the window (sizes, what's shown or
  hidden, the open panel). To change a block and keep those, write the layout's
  file, as an install does: Herdr loads it at once. `lumiherd-actions` does that
  for the other machine's shell (`shell-there`).
- Herdr takes a terminal block out of a personal layout when its terminal ends,
  with the size the person gave it. So a block whose terminal can end sits in a
  stack beside one that can't (`panel-shell`): only the ended one goes.
- Mods can't import from each other. That's why `agent-name.js` and
  `close-plan.js` are copied into each mod that uses them, and each copy must
  stay the same.
- Lumiherd never installs or changes Claude Code's status line. Agent details
  come from Claude Code's own files: `lumiherd/claude-info.py` matches each
  `~/.claude/sessions/<pid>.json` to its Herdr terminal (the process's
  `HC_TERMINAL_ID`, via `/proc` on Linux or `ps -wwE` on macOS), reads the end
  of its conversation (model, effort from the last API request, context from
  the last reply's input tokens as a share of the window Claude Code compacts
  at: 400k, or `autoCompactWindow` in its settings; cache expiry from its cache write) and writes
  `~/.cache/lumiherd/agents/<terminal>.json`. The sidebar runs it every 5s, on
  each computer with a Claude Code agent. `lumiherd/agy-info.py` does the same for Antigravity from
  agy's own files (the presence lock its process holds, the conversation's
  `gen_metadata`, `conversation_summaries.db`): model, effort, title, last
  change. Context only comes from its optional status line. A helper
  (`hc run`) goes by its `task` label, written by the agent that started it. Without
  one, a helper agy runs goes by that title, in sentence case, ahead of its `--name`,
  which is only a handle for `hc` commands; any other goes by its `--name`.
- Claude's plan limits are never in a file; Claude Code only hands them to a
  status line. Options › Session footers › Claude Code (off by default) puts in
  `lumiherd/claude-statusline.sh`, which shows model, effort, context, cache and
  limits under the prompt and saves the limits to
  `~/.cache/lumiherd/usage/claude.json` (billed by use, `{at, api}`: Bedrock,
  Vertex, Foundry or API). Any status line already there is kept in
  `~/.claude/.lumiherd-statusline-was.json` and comes back when it's off. The
  installer never turns it on. Its Antigravity switch (`setup.sh agy on`) does
  the same in `~/.gemini/antigravity-cli/settings.json` with
  `antigravity/agy-statusline.sh` (stacked under agy's own) and `agy-title.sh`,
  keeping any others in `.lumiherd-was.json` there.
- A variable-height `list` ignores `track_scroll`. Only `v_virtual_list` can be
  scrolled from code.
- Hover style can linger in screenshots taken right after a reload.
- `herdr-app check` passes mods whose drawing fails only when they render. Open
  Help and Options to see them.
- The scripts are POSIX `sh`. On Windows they need Git for Windows' `sh` on
  PATH. Codex session detection and Antigravity subagents read `/proc`, so they
  work on Linux only.
- The side panel is one stack for the whole window, not one per space.
- Usage reads Claude from `usage/claude.json`, Codex from its latest session file,
  and Gemini from Antigravity itself (`agy usage --json`, every 5 minutes, with
  `--log-file /dev/null`: each run of agy leaves a log file otherwise). Lumiherd's
  Antigravity status line (Options › Session footers) saves the same limits, and
  the plan, to `usage/antigravity.json`; the later reading shows.

## Done when

- `layout.switch {"name": "lumiherd"}` shows:
  - the sidebar: brand, spaces, usage, footer
  - the tab bar with Files, Changes, PRs, Timeline and Tasks
  - pane cards
  - the status bar
- `herdr-app status` shows no errors, and `herdr-app check` passes for every
  `mods/lumiherd*` folder and `mods/lumi-pet`.
- With a Claude Code agent running in a project, its row shows a spinner while
  it works. Its details show the model, effort and context %, the same as
  Claude Code's own `/context`.
- Opening Timeline shows that agent's prompts newest first. The working turn's
  time and ↓ tokens match the CLI's spinner line.
- With plan-progress installed, an agent's task shows in Tasks and as a third
  line under its row.
- Ctrl+Tab lists agents most recent first, and letting go of Ctrl focuses the
  picked one.
- Closing a tab with a working agent asks first, and names what ends.
- Help shows Tasks, Files/Changes/PRs, Small shell, Timeline and Usage under Panels, and Lumi under Extras.
