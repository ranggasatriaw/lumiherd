# Lumify: what the trials showed

On the Mac, 2026-12-31, with a trial layout and throwaway agents, since removed.

1. **`agent.focus` and being looked at.** Herdr's window was behind another app, where
   nothing counts as looked at, so this stays open: the agent was still `done` after the
   focus and with its terminal shown. It doesn't matter to Lumify: its list goes by
   `since`, which a look leaves alone, and a selection never runs `agent.focus`.
   What does matter: **`agent.focus` also switches the shown space** to the agent's. So
   Terminals follows the agent whose terminal was opened last.
2. **An agent on Hyperion.** The terminal block follows `agent.focus` there too.
3. **`usage` and `pet` on the dark rail** read well with `theme: "graphite"` and `chrome`
   `#17141b`. With all four services in the game style, usage takes about 290 px of the
   height, so the rail's project list needs its own scrolling.
4. **A message of two lines that starts with "- "** reached Claude Code whole through
   `hc send <t> -- <text>`. Not tried in Codex: it asked to trust the folder first, which
   is Rangga's to answer. `hc send` refuses a blocked agent (`"kind":"blocked"`, exit 9).
5. **`props().part`** differs between two blocks of one mod, and a `shared` value one
   writes redraws the other.

Also seen: `hc ls` keeps saying `done` for agents Herdr's `agents()` calls `idle`. Lumify
reads `agents()`.
