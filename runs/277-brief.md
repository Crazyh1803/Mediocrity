# Task: Independent review

Review everything this plan built, as a reviewer who wrote none of it. Check that it works, matches what each step asked for, and has no bugs. List each problem as HIGH, MED or LOW with the file and line. Do not change any files.

The plan: Rebalance work and play tasks so that only play tasks happen on the left side of the plank and only work tasks happen on the right side. Also balance how often they all happen.  These animations should trigger far enough apart that the user wants to wait to see the next one but not so often that they have seen every possible animation in the first 5 minutes of playing. The same timing logic can also be used for the conversations, although those can happen a little more often than the animations.

Its steps (hub run commits):
- 1. Enforce side rules for play and work tasks (agent, run 274, done)
- 2. Timing scheduler for animations and conversations (agent, run 275, done)
- 3. Tests and notes for the scheduler and side rules (agent, run 276, done)

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 275: Plan 273, step 2: Timing scheduler for animations and conversations (claude_code, sonnet; done)
Asked: Add a shared scheduler in a new js module (for example js/scheduler.js) and wire it into the existing activity and conversation triggers (js/crowd.js, js/main.js, js/stick dialogue code, js/data.js). Requirements: (1) animations have a minimum gap between them (about 20 to 30 seconds of play time), an average gap of about 45 to 90 seconds, and a cooldown per animation so the same one doesn't repeat for several minutes; (2) conversations can fire more often, with a shorter minimum gap and average gap; (3) play and work get a balanced share of triggers, with the chosen side from the side rules still respected; (4) a fresh session must not show every animation in its first 5 minutes, so track which ones have been shown and prefer unseen ones only after a long-enough gap. Keep all tuning numbers in js/config.js. Don't add new dependencies.
Files changed: `.ai/reviews/20261204-161026-claude.md`, `.ai/reviews/latest.md`, `STATE.md`, `decisions.md`, `index.html`, `js/config.js`, `js/crowd.js`, `js/main.js`, `js/scheduler.js`, `tests/main.test.js`, `tests/scheduler.test.js`, `tests/screens.test.js`
Agent's report:
```
I added a shared scheduler in `js/scheduler.js` and wired it into the activity and conversation triggers, but **none of it has been run**. `node --test` needed approval I couldn't get in this session, and nothing has been checked in a browser.

## Timing
All values are seconds of play time and live in `Config.SCHEDULER` in `js/config.js`. Gaps are measured from one start to the next.

| | Animations | Conversations |
|---|---|---|
| Minimum gap | 25 | 8 |
| Average gap | 60, plus a few seconds in practice | 20, plus any wait for a free figure |
| First one in a session | after 8 | right away |

- **No quick repeats:** the same animation can't start again for 4 minutes. Dancing, meditating and sword fighting count as one animation each, whichever way they're triggered.
- **Play and work:** they take turns. If the side whose turn it is can't start one for 12 seconds, the other side may go. The left/right side rules are unchanged.
- **New animations:** unseen ones are preferred only once 2 minutes have passed since the last new one. If no seen animation is available, an unseen one can still play, which will be usual in the first 4 minutes. The minimum gap limits the first 5 minutes to about 12 of the roughly 40.
- **Sessions:** what has been shown survives restarts and mode changes, but not reloading the page.

## What you'll notice
- **A much calmer plank:** an animation lasts 8–15 seconds and now starts about once a minute, so often nobody is doing one. If that's too quiet, raise `CROWD.ACTIVITY_SEC.act` or lower the average gap.
- **Pauses in talk:** the game no longer keeps someone talking at every moment.
- **Not scheduled:** using items (including reading a note), carrying, standing poses and walking happen as before.

## Files
- **Code:** new `js/scheduler.js`; changes to `js/config.js`, `js/crowd.js`, `js/main.js` and `index.html`. `js/data.js` didn't need any changes.
- **Tests:** new `tests/scheduler.test.js`; updates to `tests/main.test.js` and `tests/screens.test.js`.
- **Notes:** `STATE.md` and `decisions.md`.

## Review
- `ak-review` returned **APPROVE** with two low-severity test gaps: checking that every conversation goes through the scheduler, and that a restart keeps it. I added tests for both afterwards; those additions weren't reviewed or run.
- The reviewer was another Claude run, so it isn't a check by a different agent.
- **Delegated:** only the review (`ak-review` → Claude). I wrote the change directly, including the tests.

## Still open
- Run `node --test tests/`. The seeded 20-minute scheduler tests are the ones most likely to need tuning.
- The older five-minute tests in `tests/main.test.js` don't load the scheduler, so they still check the old, busier behaviour and don't cover the game as it now plays.
- `ak-lead` also needed approval, so I didn't run it. I didn't try `ak-test`; the last run reported that `TEST_CMD` isn't set in `.agent.env`.
```

### Run 276: Plan 273, step 3: Tests and notes for the scheduler and side rules (claude_code, sonnet; done)
Asked: Add tests for the side filter and the scheduler from the previous steps, using the project's existing test setup (check the project's test command first; if none exists, add the smallest test file that can run headless). Cover: play never chooses a work activity and work never chooses a play activity; the minimum and average gaps hold over a simulated 10-minute run; no animation appears in the first 5 simulated minutes more than once per cooldown; conversations fire more often than animations. Also add a short entry to decisions.md on the tuning values and why they were chosen. Don't change game behaviour.
Files changed: `.ai/reviews/20261204-161321-claude.md`, `.ai/reviews/latest.md`, `STATE.md`, `decisions.md`, `tests/pacing.test.js`
Agent's report:
```
I added the new tests in `tests/pacing.test.js` and the tuning entry in `decisions.md`, but **the tests haven't been run**. `ak-test` stopped with `TEST_CMD is not set`, and running Node directly needed an approval I couldn't get in this session. I didn't change any game code.

## What the tests cover

| Your requirement | How it's tested |
|---|---|
| Play never picks work, and work never picks play | The two activity lists share no names, and each side's chooser only returns its own. In 10-minute scheduled runs, every action under way or being walked to matches its half of the plank. |
| Animation gaps over 10 minutes | The minimum is at least 25 s and the average is between 45 and 90 s. |
| Conversation gaps over 10 minutes | The minimum is at least 8 s and the average is at most 40 s (twice the target, to allow for waiting on a free figure). |
| No repeats within a cooldown in the first 5 minutes | Checked in the 10-minute runs. A second test offers only dancing, so the game keeps trying to repeat it. |
| Conversations more often than animations | There are more conversation starts, with a shorter average gap. |

The 10-minute runs use three fixed random seeds. Some of this overlaps the earlier `tests/scheduler.test.js` and `tests/task_sides.test.js`, but those check sides without the scheduler and gaps over 20 minutes.

## Other changes
- **`decisions.md`:** a new "Scheduler tuning values" entry gives each number and why. The reasons come from the original brief and the code; none of the values has been playtested.
- **`STATE.md`:** it now mentions the new test file as not yet run.

## Review
`ak-review` returned **APPROVE** with no findings. The reviewer was another Claude run, so it isn't a check by a different agent. It also added its report under `.ai/reviews/`.

**Delegated:** only the review (`ak-review` → Claude). I wrote the tests and notes directly.

## Still open
- Run `node --test tests/`. If something fails in the new file, check the average-gap limits and the dancing-only test first, since both depend on how the simulated crowd actually behaves.
- Set `TEST_CMD="node --test tests/"` in `.agent.env` so `ak-test` works. I didn't find that file in the project folder.
- `ak-lead` names Codex as the code-lane lead, but I made these edits directly as this run's assigned agent.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty is measured by how long the beam holds with no drops (Easy 2:00, Medium 1:30, Hard 0:45, via a slow lean) and also changes the beam (resident weight, centring, damping, tipping angle); runs 224 and 225 and their tests have not been run yet. Run 226 added the jukebox bar and Settings > Background Tracks; its tests have not been run either (node was not allowed in that session). The last full run passed 163 tests (`node --test tests/`), covering screen navigation/Back, Easy/Medium/Hard commuter tuning, Zen no-fail, Settings `localStorage` persistence, track rotation, and the two songs registered at the time. Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `scheduler.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `jukebox.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Task sides (see `decisions.md`): play happens only left of the centre line, work only right, chosen by where the figure is (yoga, meditate, dance, sword fights and reading count as play); not yet run (`tests/task_sides.test.js`). Each side has 20 actions (`js/data.js`, `notes/*_activities.md`; drawings in `js/renderer.js`); figures pick a new one each time and otherwise just stand. Actions never overlap each other (they may cover a standing figure), and figures walk across the whole plank to find room. Nearby figures also talk (`notes/stick_dialogue.md`, mirrored in `js/crowd.js` `SPEECH_LINES`; 35 line-and-reply pairs, mostly small talk about their made-up lives, played in order and wrapped; one bubble at a time). Figures also walk and act across the plank's depth, and jumpers break up into vanishing 8-bit pixels (`tests/depth.test.js`). Runs 247 (actions: spacing, pathing, 24 new drawings, swimming removed; `tests/actions.test.js`), 248 (dialogue) and
[...rest of STATE.md cut...]

## Recent decisions
- Scheduler tuning values: Seconds of play, in `Config.SCHEDULER`. Picked from the Plan 273 brief and code reasoning; not yet playtested.
- Scheduler: when animations and conversations start: `js/scheduler.js` gates side actions, yoga, meditating, dancing and sword fights ("animations"), and talk groups and speech bubbles ("conversations"). Item uses, carries, standing poses…
- Task sides: play left, work right: A task's list follows where it happens, not where the figure spawned (replaces "Figures keep their side for life" below). Its whole span must stay on that half of `CENTRE_LINE_X`; walks to find room sta…
- Plan 232 (Milestone 1): fun/work crowd split and cross-centre dialogue: **Sides:** left side is fun activities (`Config.SIDES.FUN`, `'fun'`), right side is work activities (`Config.SIDES.WORK`, `'work'`). Each figure keeps its spawn-side…
- Stick figure actions: 20 per side, no overlap, no swimming: **Actions:** 20 work and 20 fun entries in `js/data.js` (mirrored in `notes/*_activities.md`), each with a `reach` `[behind, ahead]` in figure heights. Figures keep their side f…
- Music: stem songs that follow the beam (first song: Porch Light Glow): **Data:** songs live in `js/songs.js` (`Mediocrity.Songs.list`). Each has an `id`, a `title` and `stems`; each stem has a `src` in `assets/audio/` and a mix curve per…
- Plan 213: menus, Zen and Arcade, Settings, Credits, second song: **Screens:** `js/main.js` opens on `title` (Zen Mode, Arcade, Settings, Credits). Zen goes to theme select (`Config.ZEN.THEMES`, only Everyday Desk for now), Arcade to diff…
- Crowd rules (run 206): commuters become residents: Replaces the crossing, occupancy, turn-taking, hangout and refill rules of plans 181/196 and runs 194/204.
- Milestone 2: crowd, first part (commute waves): **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- Plan 181: jumping: **Landing:** a ballistic arc (`Physics.createJumpArc`) to `PHYSICS.GROUND_Y`; the figure is then an `idle` resident on that side.

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
