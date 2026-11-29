# Actions bar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A bar above the small shell whose buttons type git, PR and project-script commands into `lumi-shell`, in the shown space's folder.

**Architecture:** A new mod `lumiherd-actions` in a new layout block `actions` between `panel-body` and `panel-shell`. Pure logic (quoting, which buttons apply, command text) lives in `actions.js` with node tests; `main.js` gathers state (`spaces()`, `terminals()`, `git` on the space's machine, `gh` on this computer) and sends commands with `hc send`.

**Tech Stack:** Herdr mod JS (gpui-kit / gpui-base / herdr), node:test.

**Spec:** `docs/superpowers/specs/2026-11-29-actions-bar-design.md`

## Global Constraints

- Labels in English, short: `cd here`, `Update branch`, `Pull`, `Push`, `Create PR`, `Clean up`; scripts as their file name, `npm:<name>`, `make:<name>`.
- No `setTimeout`/`setInterval`: `cx.timer.every`, `cx.spawn` + `cx.sleep`.
- No sh: `exec("git", …, {on: machine})`, `exec("gh", …)` with no `on`, `exec("hc", ["send", …])` with no `on`.
- Typing only on a click, and only when `lumi-shell`'s program is a shell (POSIX or PowerShell).
- `Clean up` asks first (a second click within 4 s; the button reads `Sure?` meanwhile).
- Privacy mode (`shared("lumiherd.private")`): no folder in any text or tooltip.
- Work on branch `feat/actions-bar` from `main`; `./check.sh` passes before the PR.

## Review Focus

- A Hyperion space: folder `C:\Users\…`, shell PowerShell, cwd compared case-insensitively and slash-agnostic; commands joined with `; `, scripts as `powershell -NoProfile -ExecutionPolicy Bypass -File .\x.ps1`.
- A folder with a `'` in its name: quoted correctly for both shells.
- A space that isn't a git repo, or a repo whose remote isn't github.com: no git/PR buttons, scripts still found (none for a non-repo), no errors shown.
- `lumi-shell` running something else (a dev server, vim): no buttons enabled, a note says what's running.
- `hc` missing on the host's PATH or `hc send` failing: the bar shows the error line, nothing else breaks.

---

### Task 1: Pure logic

**Files:**
- Create: `lumiherd/mods/lumiherd-actions/actions.js`
- Test: `tests/actions.test.mjs`

**Interfaces:**
- Produces:
  - `shellKind(name: string|null) -> "posix"|"powershell"|null`: `sh bash zsh fish dash` → posix; `powershell pwsh` (any case, `.exe` stripped) → powershell; else null.
  - `quote(s: string, kind) -> string`: posix `'…'` with `'` → `'\''`; powershell `'…'` with `'` → `''`.
  - `samePath(a, b, kind) -> boolean`: trailing separators ignored; powershell: case-insensitive, `/` ≡ `\`.
  - `withCd(cmd: string, folder: string, cwd: string|null, kind) -> string`: `cmd` alone when `samePath(folder, cwd)`, else `cd <q> && cmd` (powershell `cd <q>; cmd`); `cmd === ""` → just the `cd`.
  - `gitButtons(s) -> {id, label, cmd, confirm?}[]`, `s = {branch, base /*default branch*/, upstream: string|null, ahead, behind, github: boolean, pr: {number, state, mergeStateStatus, baseRefName}|null}`. Order and rules exactly as the spec's table; `Clean up` has `confirm: true` and cmd `git switch <base> && git pull && git branch -d <branch>` (powershell joins with `; `—take `kind` as a second parameter); no upstream → Push cmd `git push -u origin <branch>`; on `base` → no Create PR / Clean up; `github: false` → no PR buttons.
  - `prStatus(pr) -> string`: `""` without a PR; `#31`, `#31 · behind main`, `#31 · merged`, `#31 · draft`.
  - `scriptButtons({files: string[], npm: string[], make: string[]}, kind) -> {id, label, cmd}[]`: `*.sh` only for posix (`./x.sh`), `*.ps1` only for powershell; npm → `npm run <n>`; make → `make <n>`; files sorted, then npm, then make.
  - `makeTargets(text) -> string[]`: lines `^([A-Za-z0-9][\w.-]*):(?!=)`, excluding `.PHONY`-style and duplicates, in order.

- [ ] **Step 1: Write the failing tests** in `tests/actions.test.mjs`, at least:
  - `quote("/a/it's", "posix") === "'/a/it'\\''s'"`; `quote("C:\\it's", "powershell") === "'C:\\it''s'"`.
  - `samePath("C:\\Users\\X\\", "c:/users/x", "powershell") === true`; `samePath("/a/B", "/a/b", "posix") === false`.
  - `withCd("git pull", "/r", "/r", "posix") === "git pull"`; `withCd("git pull", "/r", "/x", "posix") === "cd '/r' && git pull"`; `withCd("", "C:\\r", null, "powershell") === "cd 'C:\\r'"`.
  - `gitButtons` for: behind PR (`Update branch` with `gh pr update-branch 31`), no upstream (`git push -u origin feat/x`), merged PR (`Clean up`, `confirm: true`, exact cmd), on `main` (none of Create PR/Clean up), `github: false` (no PR ids).
  - `prStatus({number: 31, state: "OPEN", mergeStateStatus: "BEHIND", baseRefName: "main"}) === "#31 · behind main"`.
  - `scriptButtons({files: ["pasang.sh", "pasang.ps1", "check.sh"], npm: ["test"], make: []}, "posix")` → labels `["check.sh", "pasang.sh", "npm:test"]`; powershell → `["pasang.ps1", "npm:test"]` with cmd `powershell -NoProfile -ExecutionPolicy Bypass -File .\pasang.ps1`.
  - `makeTargets("all: x\n.PHONY: all\nVAR := 1\ntest:\nall:\n") ` → `["all", "test"]`.
  - `shellKind("pwsh.exe") === "powershell"`, `shellKind("node") === null`.

- [ ] **Step 2: Run** `node --test 'tests/actions.test.mjs'` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `actions.js` (no imports; header comment says what it is).
- [ ] **Step 4: Run** `node --test 'tests/*.test.mjs'` — Expected: all pass.
- [ ] **Step 5: Commit** `git add lumiherd/mods/lumiherd-actions/actions.js tests/actions.test.mjs && git commit -m "Actions bar: which buttons apply and their commands"`

### Task 2: The mod and its block

**Files:**
- Create: `lumiherd/mods/lumiherd-actions/main.js`, `mod.json` (`{"place": "none"}`), `jsconfig.json` and `gpui-kit.d.ts` copied from `lumiherd-tasks`
- Modify: `lumiherd/layouts/lumiherd.json` (block between `panel-body` and `panel-shell`), `lumiherd/RECIPE.md` (layout description)

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces: layout block id `actions`.

- [ ] **Step 1: Layout block** `{ "id": "actions", "type": "block", "size": {"px": 60}, "min": 34, "content": {"mod": "lumiherd-actions"} }` inserted between `panel-body` and `panel-shell` in the `panel` column.
- [ ] **Step 2: `main.js`**: header comment (what it shows, where data comes from). State:
  - `space = spaces().find(s => s.active)`; `machine = space.machine`; `folder = space.folder`.
  - `shell = terminals().find(x => x.name === "lumi-shell" && (machine ? x.address.startsWith(machine + "/") : !x.address.includes("/")))`; `kind = shellKind(shell?.agent ?? shell?.program?.name)`.
  - Git state via `exec("git", ["-C", folder, …], {on: machine})`: `rev-parse --abbrev-ref HEAD`; `rev-parse --abbrev-ref @{u}`; `rev-list --left-right --count HEAD...@{u}`; `symbolic-ref --short refs/remotes/origin/HEAD` (strip `origin/`, fallback `main`); `remote get-url origin` (github slug via the same regex shape as `branch-pr/github/model.js`); `ls-files -- ':(glob)*.sh' ':(glob)*.ps1' package.json Makefile`; `show :package.json` → `Object.keys(scripts)`; `show :Makefile` → `makeTargets`.
  - PR via `exec("gh", ["pr", "list", "--repo", slug, "--head", branch, "--state", "all", "--limit", "1", "--json", "number,state,mergeStateStatus,baseRefName,isDraft"])`.
  - Refresh git on space change and every 15 s; gh on space change and every 60 s; both 3 s after a click.
- [ ] **Step 3: Render**: row 1 `cd here` (when `!samePath(folder, shell.cwd, kind)`), the `prStatus` text, `gitButtons`; row 2 `scriptButtons`, horizontally scrollable. Without a shell kind: one dim line `lumi-shell is running <name>`. Click → `exec("hc", ["send", shell.address, withCd(cmd, folder, shell.cwd, kind)])`; failure → a dim red line with its stderr's first line. `confirm` buttons: first click sets `this.sure = id` and shows `Sure?`, a `cx.timer.after(4000, …)` clears it; a second click while sure runs it. Tooltip of `Clean up`: "Switch to <base>, pull, delete this branch".
- [ ] **Step 4: Verify** `./check.sh` → `All checks passed`; `./pasang.sh`; `./shot.sh right` on a lumiherd space — the bar shows, `check.sh` etc. listed; click `cd here` after `cd ~` in the shell → the shell goes to the repo.
- [ ] **Step 5: Commit** `git add lumiherd/mods/lumiherd-actions lumiherd/layouts/lumiherd.json lumiherd/RECIPE.md && git commit -m "Actions bar above the small shell"`

### Task 3: Options and Help

**Files:**
- Modify: `lumiherd/mods/lumiherd-options/main.js` (`DEFAULTS.actions = true`, `PANEL_ITEMS` entry `["actions", "Actions bar", "Buttons above the small shell: git, the branch's PR, the project's scripts"]`, `BLOCKS.actions = "actions"`), `lumiherd/mods/lumiherd-options/help.js` (topic `Actions bar`, after `Small shell`)

- [ ] **Step 1:** the three Options edits.
- [ ] **Step 2:** Help topic: a frame with a mock row (`cd here`, `#31 · behind main`, `Update branch`), and lines: `cd here` "The shell is in another folder: go to this space's", `Clean up` "After the merge: switch to main, pull, delete the branch (click twice)", a note "Every button types its command into the small shell, in this space's folder", a note "Hide it in Options › Panels & Lumi".
- [ ] **Step 3: Verify** `./check.sh` passes; `./pasang.sh`; toggling the switch hides/shows the bar.
- [ ] **Step 4: Commit** `git commit -am "Actions bar: switch in Options, topic in Help"`

### Task 4: Hyperion

- [ ] **Step 1:** push the branch (its own command), then on Hyperion `git fetch && git switch feat/actions-bar && powershell -NoProfile -ExecutionPolicy Bypass -File pasang.ps1`.
- [ ] **Step 2:** from the Mac, open a Hyperion space: the bar shows PowerShell's buttons (`pasang.ps1`, no `.sh`), `cd here` sends `cd 'C:\…'`; check with `hc read hyperion/<lumi-shell>`.
- [ ] **Step 3:** switch Hyperion back to `main` after the check; fixes found go in a commit on the branch.
