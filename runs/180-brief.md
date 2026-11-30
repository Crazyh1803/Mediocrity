# Task: Independent review

Review everything this plan built, as a reviewer who wrote none of it. Check that it works, matches what each step asked for, and has no bugs. List each problem as HIGH, MED or LOW with the file and line. Do not change any files.

The plan: Integrate the 1. The Living Crowd: Tiny silhouetted figures ("Everyone Else") spawn at the center of a wide wooden balance beam and stroll back and forth in organic waves, constantly shifting the center of gravity.
## 4. Crowd AI ("Everyone Else") Behaviors

Silhouettes are small dark figures ($m_{\text{crowd}} = 1.0$) that create continuous, readable momentum. Agents should implement a simple state machine for crowd entities:

1. Commute Wave (Every 12–18s): Spawns $4\text{ to }7$ silhouettes at center of the beam walking at a steady, casual pace towards an end. Gives the player clear visual anticipation to place counterweights.

2. The Overachiever / Slacker: Spawns a single figure that walks briskly to the extreme edge ($x = \pm 0.92$) and stands there, creating high leverage that requires a light counterweight on the opposite tip.

3. Object Interaction:

* When a silhouette encounters a player object on the beam:

 \* \*\*Hop Over:\*\* Small objects (paperclips, pebbles) are stepped over seamlessly.

 \* \*\*Lean / Chill:\*\* Medium/Heavy objects (coffee mugs, boomboxes) have a \$35\\%$ chance to make a passing silhouette stop and lean against them for $5\\text{--}10\\text{ seconds}$, temporarily anchoring their mass in that spot.


4. The Cleanup Crew (Object Lifecycle):

* Each dropped object has a lifespan timer (e.g., $25\text{ seconds}$).

* Once expired, the next silhouette walking toward the nearest edge will "pick up" the object (attaching it visually above or beside the silhouette) and carry it off-screen, cleanly freeing space on the beam.

5. Random gestures:
Figures standing still will sometimes exhibit random behaviors.  talking to each other, exercising, sitting, meditating, yoga poses.

Its steps (hub run commits):
- 1. Crowd config constants (agent, run 172, done)
- 2. Silhouette entity and state machine (agent, run 173, done)
- 3. Commute wave spawner (agent, run 174, done)
- 4. Crowd mass in physics (agent, run 175, done)
- 5. Wire crowd into game loop (agent, run 176, done)
- 6. Draw silhouettes (agent, run 177, done)
- 7. Crowd and physics tests (agent, run 178, done)
- 8. Record crowd design and state (milestone 1) (agent, run 179, done)

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 178: Plan 171, step 7: Crowd and physics tests (claude_code, sonnet; done)
Asked: Add tests/crowd.test.js (match the style of tests/physics.test.js) covering: wave size 4-7, interval 12-18 s with a seeded RNG, all wave members walk toward the same end, figures are removed after leaving, silhouette mass is 1.0, and the crowd shifts centre of gravity in the physics step. Run the existing test suite and make sure it passes.
Files changed: `STATE.md`, `tests/crowd.test.js`
Agent's report:
````
I added the missing tests to `tests/crowd.test.js`, but **I couldn't run the test suite, so I don't know whether it passes**. `node tests/crowd.test.js` needed approval and was refused, as was a combined `node --test` run of all three files before my edits. I checked the new tests only by reading them against `js/crowd.js` and `js/physics.js`.

**What changed**

The file already existed from an earlier run, so I kept its tests and added to it. It now also loads `js/physics.js`.

| Requirement | Coverage |
|---|---|
| Wave size 4–7 | New: seeded runs produce every size from 4 to 7, and the lowest and highest random values give 4 and 7 |
| Interval 12–18 s | New: checked with literal numbers across three seeds, including the first wave |
| Same end | New: every member keeps moving toward one end and is removed there, with both directions seen |
| Removed after leaving | Mostly covered already; the same-end test adds a check on where removal happens |
| Mass 1.0 | New |
| Centre of gravity in the physics step | New: one test with a standing figure against an item, one with a walking wave |

I also updated the crowd line in `STATE.md`.

**Still open**
- **Run the tests** from the project folder, or allow `node` for this project so the hub's agents can:
  ```
  node tests/crowd.test.js
  node tests/physics.test.js
  node tests/main.test.js
  ```
- **Mass tuning:** earlier runs suggested lowering `SILHOUETTE_MASS` to about 0.2 because a wave may tip the beam. As requested, the tests now require 1.0, so changing it means updating the mass test and the standing-figure physics test.
- **Review:** no independent code review was run.
````

### Run 179: Plan 171, step 8: Record crowd design and state (milestone 1) (claude_code, sonnet; done)
Asked: Update decisions.md with the crowd design choices made in this milestone (state machine, RNG injection, wave timing, mass model) and update STATE.md with what is done (commute waves, physics, rendering, tests) and what is left (overachiever, object interaction, cleanup crew, random gestures). Keep the edits short.
Files changed: `STATE.md`, `decisions.md`
Agent's report:
```
I updated `decisions.md` and `STATE.md` to record the crowd design and where milestone 1 stands. This was a docs-only change, with nothing delegated and no independent review.

- **`decisions.md`** (was empty): records the state machine, RNG injection, wave timing and mass model, checked against `js/crowd.js`, `js/physics.js` and `js/main.js`.
- **`STATE.md`:** the summary now says commute waves, crowd physics, silhouette drawing and tests are done in code. A new line lists what's left: overachiever, object interaction, cleanup crew and random gestures. It stays under 60 lines.

The project brief labels the crowd work "Milestone 2", while your task calls this milestone 1. `STATE.md` and `decisions.md` follow the brief's numbering.

**Still open**
- **Tests:** none of the three files ran, because `node` needed approval. Run `node tests/physics.test.js`, `node tests/crowd.test.js` and `node tests/main.test.js`.
- **Browser check:** the silhouettes and HUD haven't been seen on screen.
- **Wave entry point:** the brief has waves start at one end and cross the beam, but the code starts them at the centre. I recorded this difference; decide whether to keep it or change the code.
- **Mass tuning:** earlier hand estimates suggest one wave at mass `1.0` can tip an unattended beam.
- **Random gestures:** the brief section on crowd behaviour doesn't describe these, so they may need a short spec before anyone builds them.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. From Milestone 2, commute waves, crowd physics, silhouette drawing and tests are done in code; overachiever, object interaction, cleanup crew and random gestures are left. Neither the HUD nor the tests have been run yet (execution was not permitted).

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

### Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends, `leaving` despawns past the margin. `update()` also runs commute waves (4-7 `leaving` figures every 12-18 s, from the centre toward one end, staggered 0.2-0.5 s). Tests (`node tests/crowd.test.js`, never run) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Crowd weight in physics: `Physics.step(world, dt, crowd)` and `computeTorque(world, crowd)` take an optional `Mediocrity.Crowd` crowd (total mass at its centre of mass); `computeTorque` also returns `totalMass` and `centerOfGravity`. The caller runs `Crowd.update`.
- Crowd in the game loop (`js/main.js`): created on start, updated each fixed step (held while paused or soft-resetting), passed to `Physics.step`. `world.crowd` shares `crowd.figures`, so figures draw, slide off on soft reset and weigh once. Fresh crowd after a soft reset or `app.restart()` (no UI calls it). Tests: `node tests/main.test.js`.
- Crowd drawing (`drawCrowd` in `js/renderer.js`): small ink figures (head, body, arms, legs), height `beamLength * 0.04` (min 18 px). `walking`/`leaving` swing legs and arms by distance walked and fade out past a beam end; `standing`/`sliding` hold a still pose. Not yet seen in a browser.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button stub (`state.muted`, `HUD.onMuteChange`, optional `Mediocrity.Audio.setMuted`).

- `tests/physics.test.js` (`node tests/physics.test.js`, no dependencies): torque, damping, mass tiers, zones, soft reset, playtime clock, and classic-script/`file://` checks on `index.html` and `js/*.js`.
- `goldenMeanStreak` now resets on leaving the Golden Mean and in `resetWorld` (it never reset before).

### Broken or unfinished
- Crowd, not started: overachiever (one brisk walker to `x = ±0.92` who stands there), object interactio
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` walks past it and is removed beyond `DESPAWN_MARGIN`, `standing` holds still. `Crowd.update` and the crowd mass readouts i…

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
