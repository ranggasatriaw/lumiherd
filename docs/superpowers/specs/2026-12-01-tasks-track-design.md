# Tasks: the desktop plan-progress track

## Why
The Tasks panel (`lumiherd/mods/lumiherd-tasks`) works, but Rangga finds the
bars plan-progress draws in Claude desktop livelier and more colorful. The goal
is that look in the panel; nothing about the panel's function was a problem.

## Goals
- Replace each card's 4 px progress bar with a dotted track like the desktop's:
  the desktop's state colors, a pill at the head naming the active step
  (`Stage › step` when there are several stages), a checkpoint line at each
  stage boundary, and a light wave streaming through the finished part.
- Motion means something is still happening: the wave runs for `running`, at
  half speed for `needs_input`, and not at all for `done` and `error`. The
  active step's mark pulses.
- The track slides forward when a step finishes.

## Non-goals
- The data source, card order, header, step list and privacy mode stay as
  they are.
- No hover clocks, checkpoint times or agent strips from the desktop.

## Anti-goals
- Noticeable CPU cost, on the Mac or on Hyperion.
- A done task drawing the eye away from a running one.

## Constraints
- Works on Mac and on Hyperion (Windows): the braille font needs a fallback
  that exists there.
- The wave stays visible on light and dark themes.
- Animation is native (`frames`, `loop`, `transition`): render does not run
  per frame.

## Approaches
- **A. Animate the current card:** gradient bar with a sweeping shine, pulsing
  active step. Least code, least like the desktop.
- **B. Copy the desktop track (picked):** dotted track and pill as above.
  Rangga picked B, with A as the fallback if B proved heavy. A spike drew the
  dots as one braille text run per layer and the wave as native `frames`; on
  the Mac the per-second CPU floor was the same with and without animation
  (about 10–12%), within the noise of other agents.
- **C. Pre-rendered animated images:** dropped; the content is live data.

## Decided
- Wave per state as in Goals; done bars show no pill.
- Desktop colors: running `#7858CA`, needs_input `#AD6400`, error `#C5353E`,
  done `#18883A`.

## Builder's calls (Claude's, open to correction)
- The pill sits right of the head up to 60% progress, left of it beyond.
- The wave's color is a mix toward the theme's foreground or background,
  whichever contrasts with the state color, so it shows in both themes.
- Font fallback order and track height.
