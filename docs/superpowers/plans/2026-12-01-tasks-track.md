# Tasks Track Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Tasks panel's 4 px progress bar with the desktop plan-progress track: dotted, colored, with a pill, stage checkpoints and a streaming wave.

**Architecture:** One file changes, `lumiherd/mods/lumiherd-tasks/main.js`. The track is a `track(plan, i, steps, done, color)` element in `render`. The dots are braille text, one text run per layer: dim base, a colored layer clipped to the progress width, and the wave on top. All motion is native gpui-kit (`frames`, `loop`, `transition`), so `render` never runs per frame.

**Tech Stack:** Herdr mod JS, gpui-kit (`~/.config/herdr-app/gpui-kit.d.ts`).

**Spec:** `docs/superpowers/specs/2026-12-01-tasks-track-design.md`

**Spike for reference:** `/private/tmp/claude-501/-Users-rangga-Code-lumiherd/1866d72a-e7a5-4ced-b328-b0526f691524/scratchpad/spike.diff`. Its approach works; its demo tasks and `when(false…)` hack must not ship.

## Global Constraints
- State colors: running `#7858CA`, needs_input `#AD6400`, error `#C5353E`, done `#18883A`.
- Wave: running at 50 ms a frame, needs_input at 100 ms, none for done and error.
- The active step's mark pulses: `loop("opacity", { from: 0.3, to: 1, period: 1400 })`.
- The progress width animates: `transition("width", { duration: 600, easing: "ease-out" })`.
- No `setTimeout`. English UI and comments. Keep the mod header true (AGENTS.md, Comments).
- Must render on Mac and Hyperion (Windows).

## Review Focus
- A plan with no steps (`stages` empty): the track shows empty dots, no pill, no NaN width.
- A plan of one stage: no checkpoints, and the pill shows only the step title.
- A narrow panel: the pill text truncates and does not push the `n/m` count off the card.
- The light theme: the wave and the checkpoints stay visible.
- Windows: the braille font exists. A missing glyph would render as boxes.

---

### Task 1: The track

**Files:**
- Modify: `lumiherd/mods/lumiherd-tasks/main.js` (constants near `STATE`, `color`, `step`, `card`, header comment)

**Interfaces:**
- Produces: `track(p, i, steps, done, c)`, which returns an element used in `card` in place of the old bar.

- [ ] **Step 1:** Add the constants `STATE_COLOR`, `COLS = 90`, `DOTS` (`"⣿"` × COLS) and `WAVE` (a list of COLS + 10 frames: a 10-character band of `⣿` moving over `⠀` U+2800). Add `brailleFont()`, which returns `"Menlo"` when `window()?.platform === "macos"`, and otherwise `"Segoe UI Symbol"`. `color(s)` reads `STATE_COLOR`.
- [ ] **Step 2:** Write `track`, porting it from the spike with these fixes:
  - Wave only for running and needs_input, at the speeds in Global Constraints.
  - The wave color is a fixed light tint of the state color, which reads on both themes.
  - Checkpoint marks are 2 px lines at each stage boundary. They did not show in the spike: find out why (percent `left` on an absolute child, or z-order) and fix it.
  - The pill sits at the head, on the right side up to 60% progress and on the left side beyond. It truncates, with `max_w` about 60% of the track. There is no pill when the task is done or has no active step.
- [ ] **Step 3:** In `step`, add the pulse to the active mark, colored with `STATE_COLOR.running`.
- [ ] **Step 4:** Update the header comment: describe the track (colors, pill, checkpoints, wave only while working or waiting).
- [ ] **Step 5:** Run `./check.sh`. Expected: `All checks passed`.
- [ ] **Step 6:** Run `./pasang.sh`, open Tasks on an agent with plans (this session has some), then `./shot.sh right`. Expected: track, pill and checkpoints visible, with the wave on the running card only. If no live plans are at hand, check the Review Focus cases with a temporary local edit and remove it before committing.
- [ ] **Step 7:** Commit: `Tasks: the desktop plan-progress track`.

### Task 2: Hyperion and the PR

- [ ] **Step 1:** Push the branch. On Hyperion, `git fetch && git switch feat/tasks-track && pasang.ps1` (through a copied `.ps1`, per AGENTS.md).
- [ ] **Step 2:** Ask Rangga to look at Tasks on Hyperion's own screen: braille dots, not boxes. If they show as boxes, try `"Segoe UI Emoji"` or `"Cascadia Mono"`, then reinstall.
- [ ] **Step 3:** Switch Hyperion back to `main` and open the PR (title in English, body in Indonesian).
