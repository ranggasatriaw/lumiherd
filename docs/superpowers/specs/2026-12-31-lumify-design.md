# Lumify: a board to watch agents from above

## Why
Rangga's view: with agents doing the coding, nobody should have to watch a
terminal scroll. What matters is seen from above ("eagle view"): who needs an
answer, who is working, what came out. Lumiherd is built around terminals, so
this is a new layout with its own name, not a change to Lumiherd.

When an agent says it's finished, Rangga first looks at the result itself (a page
in the browser, an app, or a picture the agent sent), then checks the pull
request. The Finished card follows that order.

Mockup: https://claude.ai/artifact/QYxEDZfun3w7P4pkchBd6r, artboard "Board with
four fixed cards". The other two artboards are earlier versions.

## Goals
- One look at the Board answers: who needs me, who is working and how far, what
  finished and is it good, without opening a terminal.
- The five cards never move or change size. What grows scrolls inside its card.
- A finished result or a question stays on the Board until Rangga has dealt with it.
- The terminal is one click away, at a fixed size.

## Non-goals (first version)
- Answer buttons in Needs you (the mockup shows them). Herdr says that an agent
  waits, not what it asks; reading that off each CLI's screen is untested. They come
  later, once a trial shows it is safe. The first version has Open.
- Screenshots taken by Lumify. Pictures are the ones agents send.
- Pictures from agents on another computer (each computer's own Herdr shows its own).
- Timeline, Pull requests and Usage pages in the rail. Pull requests are a tab in
  the Pull requests card; for the rest, a button in the rail switches to Lumiherd.
- Keys of its own. Lumiherd's (Ctrl+Tab, Ctrl+Shift+W and X) go to its sidebar mod and
  do nothing here.
- A dark Board and search.

## Anti-goals
- Changing how Lumiherd looks or works.
- Animation. Any animation makes Herdr redraw its whole window.
- Numbers repeated in several places (the count strip was dropped for this).

## Constraints
- Works on the Mac and on Hyperion (Windows).
- A mod runs only in a layout that has it, and starts the first time it shows.
  Lumiherd's data collector is in its sidebar mod, so it does not run here.
- Mods can't import from each other, but can read each other's files by path.
- Privacy mode (`lumiherd.private`) hides names, folders, task text, replies and
  pictures in everything Lumify draws. As in Lumiherd, a terminal's own content is
  not hidden, nor are Herdr's own menus.
- Other computers, production ones included, are only read, and only where
  an agent runs, as Lumiherd does now.
- `./check.sh` passes; its rules (no `setTimeout`, `shExec`, identical copies of
  `sh.js` and `plan-store.js`) hold here too.

## Approaches
- **A. Its own data (picked by Rangga):** Lumify collects what it needs and the
  cards draw it. Lumiherd stays untouched and the look can follow the mockup.
  Costs some duplicated reading code.
- **B. Lumiherd's sidebar plus four cards:** fastest, but keeps Lumiherd's look and
  lists the agents twice.
- **C. Split the data out of Lumiherd first:** cleanest, but takes apart the
  3,287-line mod Rangga uses all day. Still possible after A.

## The layout
`lumiherd/layouts/lumify.json`, with a preview picture `lumify.svg`.

```
root (row)
├── rail (column, dark, fixed width)
│   ├── lumify {part: "rail"}     brand, Board / Terminals, projects, New agent
│   ├── lumiherd-usage            limits (Lumiherd's mod; its block id must be `usage`)
│   └── lumi-pet                  Lumi (Lumiherd's mod as it is)
└── pages (stack)
    ├── board (column)
    │   ├── lumify {part: "header"}       "Board" and the computer filter
    │   └── row of three columns, 27 : 29 : 44
    │       ├── needs over working        42 : 58, lumify {part: "needs"}, {part: "working"}
    │       ├── results over prs          42 : 58, lumify {part: "results"}, {part: "prs"}
    │       └── agent                     lumify {part: "agent-head"}
    │                                       stack: summary (mod) | terminal (agent block)
    └── terminals (column)        lumify {part: "tabs"} + the active tab's panes
```

One mod folder, `lumiherd/mods/lumify`, draws every part, chosen by its `part`
prop, so the parts can share code. The rail part is always on screen, so it also
collects the data and passes it on through shared `lumify.board`. The tab bar is
Lumify's own and plain (names, +, close), since the shipped one ignores privacy mode
and Lumiherd's has buttons for panels that aren't here.

## The cards
**Needs you N.** Agents Herdr reports as `blocked`, longest wait first: name,
project, how long, your last prompt to it. Open selects the agent and shows its
terminal, since the answer is typed there. Empty: "Nobody is waiting for you."

An agent that ended its turn with a question ("Want me to open the pull request?") is
`done` for Herdr, not `blocked`. It goes here too (Rangga's choice: it is asking, so it
is waiting), under the blocked ones. It counts as a question when the last paragraph
of its reply ends with "?"; known for Claude Code only. Its row shows the question and
its pull request, with Open (the Summary, with its picture and the message box to
answer in) and **Mark as finished**.

**Working N | Idle N** (tabs). Working: name, the current step, "Step 5 of 7" with
one segment per step, and time. Steps come from plan-progress; an agent without
them shows your last prompt, else its terminal title, and no segments. Idle: name,
project, how long, and Mark as unread. With nobody working, Idle shows by itself.

**Finished N.** Newest first:
- the last picture it sent since your last prompt, when there is one; a click shows
  it over the whole window
- name, project, when, and the first sentence of its reply
- its pull request: number and checks (passed, running, failed)
- **Open page** when a dev server runs in its folder, **View PR** when it has one, and
  **Mark as seen** and **Mark as unread**

**Pull requests N.** Rangga's open ones in the repos of the open spaces, with state
(ready to merge, checks failed, changes asked, in review, draft).

**A pull request in the big card.** A click on one, or View PR, shows it where the agent
was; Close or a click on an agent goes back. It has:

- **Checks 6/6**: each with its time, failed ones first. A failed GitHub Actions check
  opens to the last lines of its log; the others open their page.
- **Files 4**: each with +/− counts; a click opens its changes below it. They come from
  GitHub, so a branch that isn't on this computer shows too.
- **Preview ↗**: the page of its preview deployment, else one a hosting bot linked in a
  comment, else the dev server in the folder of an agent on its branch. Without one, no tab.
- **The button for its state**: Merge when it's ready, Update branch when its base has
  newer commits, Ask agent to fix when checks fail or it conflicts (a message to the agent
  on its branch), Mark as ready for a draft. Merge takes two clicks, looks again first, and
  only merges the commit that was shown, the way you merge in that repo. Closing, reviews
  and comments stay in Lumiherd's Pull requests panel and on GitHub.

**The agent card.** Name, project, CLI, computer, and Summary | Terminal. It opens
on Summary: the picture, the whole reply (Markdown), the steps, and a message box.
For a CLI whose replies can't be read, the last lines of its screen instead of the
reply. Terminal is the real one; there the box is gone, since you type in it. An
expand button opens the agent's tab in Terminals: at 1440 px wide the card fits
about 73 columns, which is under the usual 80.

**Questions.** When a Claude Code agent waits on a question with options, a card with the
question takes the message box's place: each option (its description under it) is a
button, "1 of 3" when there are several, and a box for an answer of your own. One choice:
a click answers and the next question shows. Several choices: click them, then Next. With
more than one question the answers are shown before Submit answers. The question is read
from the terminal's screen and answered with the dialog's own keys, only if the screen
still asks the same. Permission prompts, other CLIs, a screen that can't be read and
privacy mode keep "Answer it in its terminal". A question at the end of a reply is
answered in the message box.

Clicking an agent anywhere changes only this card. It also follows Herdr's own agent
choice (`focused().agent`), so Lumi and the agent keys work.

## Ended turns: Lumify's own list
Herdr turns `done` into `idle` once the agent has been looked at, so Lumify keeps a
list of turns that ended, in shared `lumify.ended`, that survives a restart. Each is
in one place:

```
turn ends with a question  -> Needs you
turn ends otherwise        -> Finished
Mark as finished           Needs you -> Finished
Mark as seen               Finished  -> Idle
Mark as unread             Finished or Idle -> Needs you
```

- **On the list:** an agent Herdr reports as `done`, or that stopped working while Lumify ran.
- **Off the list:** the agent works again (its marks go too) or its terminal is gone. An
  item in Finished also goes when its pull request is merged while it's there; one
  already merged when the turn ended stays.
- An agent Herdr reports as `blocked` is always in Needs you, without Mark as finished.
- Looking at an agent, here or in Lumiherd, moves nothing.
- While Lumiherd is shown, Lumify doesn't run: what finishes then is added on return
  only if Herdr still says `done`, that is, if it wasn't looked at.

Selecting an agent for its Summary must not make Herdr count it as looked at, so
`agent.focus` runs only when its terminal is asked for.

## Where the data comes from
| What | Source | How often |
|---|---|---|
| Agents and status | Herdr `agents()` | live |
| Session, folder, last prompt | Lumiherd's `claude-info.py`, run by path | 5 s |
| Steps | plan-progress's store (`plan-store.js`, a copy) | 5 s |
| Reply, pictures, links | `lumiherd-prompts/prompts.py`, by path | when a turn ends, and on selecting |
| Picture copies, small and large | a script of its own, made like `lumiherd-prompts/stage.py`, whose copies are 160 px | once per picture |
| Questions | the screen of a blocked Claude Code agent (`hc read`) | 1 s while the Board shows |
| Pull request | a PR link in the reply, else the branch of its folder; `gh` on this computer | when a turn ends, then 60 s |
| Pull requests card | `gh pr list` per repo | 2 min, and after a button changed one |
| The pull request shown | `gh pr view`, its files, deployments and comparison with its base | 1 min, 20 s while checks run |
| Dev servers | `lsof`, as the Servers panel | 10 s |

Nothing is read while the window is hidden; `gh` and `lsof` only while the Board
shows. A source that fails leaves its line out; it never empties a card. When `gh` is
missing or signed out, the Pull requests card says so.

**Agents on another computer** get everything except pictures and Open page: the same
scripts run there, as `claude-info.py` does now, and git is asked there, while `gh`
runs here with `--repo`, as in Lumiherd's actions bar.

**Windows:** Open page is missing there, since a port's folder can't be read. The rest
is the same.

## The look
From the mockup: rail and agent card ink `#17141b`, Board `#ebe8ed`, cards white,
Needs you amber `#ffb52e`, working blue `#4da3f5`, New agent crimson `#e2263f`.
Amber is used only for what waits for Rangga. Hanken Grotesk for text, bundled
with the mod; the terminal keeps Rangga's own font settings.

The layout's theme is a dark one with these colours, so the terminal, Lumiherd's two
mods and the Terminals page sit well beside the ink rail; the light Board is painted by
Lumify itself. The theme picker therefore changes everything but the Board. If the two
mods still don't fit, Lumify draws its own limits (from shared `lumiherd.usage`) and
its own Lumi.

## The rail
- Board (with the number waiting) and Terminals.
- Projects: the open spaces with a dot per agent in its state's color. A click opens
  the space in Terminals.
- New agent: Lumiherd's `lumiherd-new-menu`.
- Settings: Herdr's own, at Look, where Lumify's options are (Pull requests, Usage and
  Lumi, each on or off).
- The privacy eye, and a button that switches to Lumiherd (`layout.switch` by name).
- Computer filter (in the header): All, and each computer that has an agent now. Hidden
  when there is only one.

## Done when
- With several agents running on the Mac, each is in the right card within 5 seconds
  of a state change, and no card moves.
- A Claude Code agent that sends a picture and opens a PR shows both in Finished, and
  is still there after its terminal was opened and after Herdr restarted.
- A reply that ends with a question lands in Needs you, and each mark moves it as above.
- Switching to Lumiherd and back keeps the list and its marks.
- The same holds on Hyperion, without Open page.
- Idle CPU with Lumify shown is no higher than with Lumiherd.
- With privacy mode on, no name, folder, reply or picture is readable.
- The rules for which card an agent belongs in have node tests.

## Try first
Three things the documents don't settle; each is a short trial before the cards:
1. Whether `agent.focus` on a hidden terminal marks the agent as looked at, and whether
   the agent block follows it on another computer.
2. Whether `lumiherd-usage` and `lumi-pet` read well on the dark rail.
3. Whether a message sent to an agent from the Summary arrives whole, with line
   breaks, in Claude Code and Codex.

## Left to the builder
Exact sizes, file split inside the mod, icon choice, wording of small labels, and how
the preview picture looks.
