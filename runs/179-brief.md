# Task: Record crowd design and state (milestone 1)

Update decisions.md with the crowd design choices made in this milestone (state machine, RNG injection, wave timing, mass model) and update STATE.md with what is done (commute waves, physics, rendering, tests) and what is left (overachiever, object interaction, cleanup crew, random gestures). Keep the edits short.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 177: Plan 171, step 6: Draw silhouettes (claude_code, sonnet; done)
Asked: In js/renderer.js, draw each silhouette as a small dark figure (head, body, arms and legs with a simple walk-cycle leg swing) standing on the beam surface at its x. Procedural canvas shapes only; no image assets. Scale to match the existing beam drawing. Draw standing figures without the swing.
Files changed: `STATE.md`, `js/renderer.js`
Agent's report:
```
The crowd is now drawn as small dark walking figures, but **I haven't run it or seen it on screen**. Running `node` needed approval, so the code is checked only by reading it and working through the sizes.

**What changed**
- **`js/renderer.js`:** `drawCrowd` replaces the old placeholder drawing. It uses canvas shapes only.
  - **Figure:** each has a head, body, two arms and two legs, with its feet on the beam surface at its x and tilted with the beam.
  - **Walking:** `walking` and `leaving` figures swing their legs, with arms swinging opposite and a slight body bob. The swing follows distance walked, so it stops when the game is paused.
  - **Standing:** figures stand still with legs and arms slightly apart. Figures sliding off during a soft reset use the same pose.
  - **Scale:** height is 4% of the beam length (about 32 px on an 800 px beam, never under 18 px). I based this on the proportions in `Base Image.jpg`.
- **`STATE.md`:** added a line describing the crowd drawing.

**One addition you didn't ask for:** figures walking past a beam end now fade out before they're removed, so they don't appear to stand on thin air.

**Still open**
- **Browser check:** open `index.html` and wait 12–18 s for the first wave. Check figure size, the leg swing and the pose on a narrow phone-sized window.
- **Tests:** run `node tests/physics.test.js`, `node tests/crowd.test.js` and `node tests/main.test.js`. I added no drawing test, as how the figures look needs a visual check.
- **Beam tipping:** the earlier runs' estimate still stands that one wave can tip an unattended beam. That could interrupt your visual check; lowering `SILHOUETTE_MASS` in `js/config.js` to about 0.2 should prevent it.
- **Review:** no independent code review was run.
```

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

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 scaffold, seesaw physics, hand-drawn Canvas renderer, desktop/touch drop controls, starter data + minimalist HUD, and physics/`file://` tests are written. Neither the HUD nor the tests have been run yet (execution was not permitted in those runs).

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
- Playtime is not saved between sessions; Vibe Pack drawer and audio are later milestones (tapping the clock currently drops an item).

### Next
- Run `node tests/p
[...rest of STATE.md cut...]

## Recent decisions
None recorded yet.

## Files named in the task
### `STATE.md`
```
# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 scaffold, seesaw physics, hand-drawn Canvas renderer, desktop/touch drop controls, starter data + minimalist HUD, and physics/`file://` tests are written. Neither the HUD nor the tests have been run yet (execution was not permitted in those runs).

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

## Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends, `leaving` despawns past the margin. `update()` also runs commute waves (4-7 `leaving` figures every 12-18 s, from the centre toward one end, staggered 0.2-0.5 s). Tests (`node tests/crowd.test.js`, never run) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Crowd weight in physics: `Physics.step(world, dt, crowd)` and `computeTorque(world, crowd)` take an optional `Mediocrity.Crowd` crowd (total mass at its centre of mass); `computeTorque` also returns `totalMass` and `centerOfGravity`. The caller runs `Crowd.update`.
- Crowd in the game loop (`js/main.js`): created on start, updated each fixed step (held while paused or soft-resetting), passed to `Physics.step`. `world.crowd` shares `crowd.figures`, so figures draw, slide off on soft reset and weigh once. Fresh crowd after a soft reset or `app.restart()` (no UI calls it). Tests: `node tests/main.test.js`.
- Crowd drawing (`drawCrowd` in `js/renderer.js`): small ink figures (head, body, arms, legs), height `beamLength * 0.04` (min 18 px). `walking`/`leaving` swing legs and arms by distance walked and fade out past a beam end; `standing`/`sliding` hold a still pose. Not yet seen in a browser.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button stub (`state.muted`, `HUD.onMuteChange`, optional `Mediocrity.Audio.setMuted`).

- `tests/physics.test.js` (`node tests/physics.test.js`, no dependencies): torque, damping, mass tiers, zones, soft reset, playtime clock, and classic-script/`file://` checks on `index.html` and `js/*.js`.
- `goldenMeanStreak` now resets on leaving the Golden Mean and in `resetWorld` (it never reset before).

## Broken or unfinished
- Playtime is not saved between sessions; Vibe Pack drawer and audio are later milestones (tapping the clock currently drops an item).

## Next
- Run `node tests/physics.test.js`, `node tests/crowd.test.js` and `node tests/main.test.js`; fix any failures.
- Open `index.html` and check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

## Watch out for
- Tuning: by hand estimate, even a 4-figure wave (mass `1.0` each) tips an unattended beam (about `1.5` torque tips it). Consider `SILHOUETTE_MASS` near `0.2`.
- Keep `world.crowd === crowd.figures`: soft reset only slides off `world.crowd`.
- The level bubble moves toward the heavy (low) side so it matches the zone names, unlike a real spirit level.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #178 Plan 171, step 7: Crowd and physics tests: claude_code, done; tests/crowd.test.js
- #177 Plan 171, step 6: Draw silhouettes: claude_code, done; js/renderer.js
- #176 Plan 171, step 5: Wire crowd into game loop: claude_code, done; js/main.js, tests/main.test.js
- #175 Plan 171, step 4: Crowd mass in physics: claude_code, done; js/physics.js, tests/physics.test.js
- #174 Plan 171, step 3: Commute wave spawner: claude_code, done; js/config.js, js/crowd.js, tests/crowd.test.js
- #173 Plan 171, step 2: Silhouette entity and state machine: claude_code, done; index.html, js/config.js, js/crowd.js +1 more
- #172 Plan 171, step 1: Crowd config constants: claude_code, done; js/config.js
- #171 Plan: Integrate the 1. The Living Crowd: Tiny silhouetted figures: claude_code, done
```

### `decisions.md`
```

```

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
