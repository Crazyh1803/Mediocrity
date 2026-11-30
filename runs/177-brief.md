# Task: Draw silhouettes

In js/renderer.js, draw each silhouette as a small dark figure (head, body, arms and legs with a simple walk-cycle leg swing) standing on the beam surface at its x. Procedural canvas shapes only; no image assets. Scale to match the existing beam drawing. Draw standing figures without the swing.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 175: Plan 171, step 4: Crowd mass in physics (claude_code, sonnet; done)
Asked: In js/physics.js, add the crowd's total mass and its x position to the centre-of-gravity and torque calculation, so silhouettes shift the balance as they walk. Keep the existing player-object logic and its API unchanged; pass the crowd in as an optional argument so existing tests still pass.
Files changed: `STATE.md`, `js/physics.js`, `tests/physics.test.js`
Agent's report:
```
The crowd's total mass and position now count toward the beam's torque and centre of gravity. **I haven't run any tests**: `node` needed approval in both Git Bash and PowerShell.

**What changed**
- **`js/physics.js`:**
  - `computeTorque(world, crowd)` and `step(world, dt, crowd)` accept an optional crowd from `Mediocrity.Crowd`. It counts as its total mass at its centre of mass, and figures that are off the beam weigh nothing.
  - `computeTorque` now also returns `totalMass` and `centerOfGravity`, a beam x position covering resting objects and the crowd (0 when the beam is empty).
  - Without a crowd argument, torque is calculated as before, and the player-object logic is the same.
  - If `world.crowd` and `crowd.figures` are the same array, the figures are counted only once.
- **`tests/physics.test.js`:** now also loads `crowd.js`, with new tests for the combined torque and centre of gravity, the empty case, double counting, and the balance following a figure that moves.
- **`STATE.md`:** records the new argument and the two wiring issues below.

**Still open**
- **Tests:** run `node tests/physics.test.js` and `node tests/crowd.test.js`.
- **Not in the game yet:** `main.js` doesn't pass a crowd to `step`. The wiring step needs to call `Crowd.update` and then `Physics.step(world, dt, crowd)`.
- **Waves may tip the beam:** it takes about 1.5 torque to tip it. By my hand estimate (not simulated), even a 4-figure wave at mass 1.0 each would do that on a level, empty beam. Consider lowering `SILHOUETTE_MASS` in `js/config.js` before wiring it in.
- **Soft reset:** a crowd passed as an argument has no torque during the reset, but its figures don't slide off. They keep walking if you keep updating them, and their weight returns afterwards. The wiring step should clear or pause the crowd during a reset.
- **Review:** no independent code review was run.
```

### Run 176: Plan 171, step 5: Wire crowd into game loop (claude_code, sonnet; done)
Asked: In js/main.js, create the crowd on game start, call its update(dt) and the commute spawner each frame, pass the crowd into the physics step, and reset it on restart. Pause the crowd when the game is paused. Do not change the HUD.
Files changed: `STATE.md`, `js/main.js`, `tests/main.test.js`
Agent's report:
```
The crowd is now wired into the game loop in `js/main.js`, but **I haven't run any code**. `node` needed approval in both Git Bash and PowerShell, so the new and existing tests are unverified.

**What changed in `js/main.js`**
- **Start:** a crowd is created along with the physics world.
- **Each step:** `Crowd.update(dt)` runs on the fixed simulation timestep, then the crowd is passed into `Physics.step`. `update` already runs the commute spawner, so there's no separate call.
- **Drawing and weight:** the physics world and the crowd share one list of figures. The existing renderer draws them as simple placeholder silhouettes, and their weight counts only once. Without this, they would push the beam while invisible.
- **Pause:** the crowd and its wave timer stop with the existing `state.paused` check. I didn't find anything in `main.js` that sets it.
- **Soft reset:** figures slide off, the rest of any wave is dropped, and no new ones spawn. When the reset finishes, the crowd starts fresh, so the next wave is 12–18 s later.
- **Restart:** the game had no restart function, so I added `app.restart()`, which clears the world and creates a new crowd. Playtime is kept, and no button or key calls it yet.

**Other files**
- `tests/main.test.js` (new): six tests covering startup, per-frame updates, wave spawning, pause, restart and soft reset, using a stand-in for the browser.
- `STATE.md`: updated to match.

The HUD is unchanged.

**Still open**
- **Waves will probably tip the beam:** by hand estimate (not simulated), even a 4-figure wave at the current mass of 1.0 each tips it if the player doesn't counterbalance. Expect this soon after the first wave arrives. Lowering `SILHOUETTE_MASS` in `js/config.js` to about 0.2 should stop a wave tipping it on its own. I didn't change it because it's a gameplay tuning choice.
- **Tests:** run `node tests/main.test.js`, `node tests/crowd.test.js` and `node tests/physics.test.js`.
- **Browser check:** open `index.html` and watch a wave cross the beam.
- **Review:** no independent code review was run.
```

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
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends, `leaving` despawns past the margin. `update()` also runs commute waves (4-7 `leaving` figures every 12-18 s, from the centre toward one end, staggered 0.2-0.5 s). Tests: `node tests/crowd.test.js`.
- Crowd weight in physics: `Physics.step(world, dt, crowd)` and `computeTorque(world, crowd)` take an optional `Mediocrity.Crowd` crowd (total mass at its centre of mass); `computeTorque` also returns `totalMass` and `centerOfGravity`. The caller runs `Crowd.update`.
- Crowd in the game loop (`js/main.js`): created on start, updated each fixed step (held while paused or soft-resetting), passed to `Physics.step`. `world.crowd` shares `crowd.figures`, so figures draw, slide off on soft reset and weigh once. Fresh crowd after a soft reset or `app.restart()` (no UI calls it). Tests: `node tests/main.test.js`.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button stub (`state.muted`, `HUD.onMuteChange`, optional `Mediocrity.Audio.setMuted`).

- `tests/physics.test.js` (`node tests/physics.test.js`, no dependencies): torque, damping, mass tiers, zones, soft reset, playtime clock, and classic-script/`file://` checks on `index.html` and `js/*.js`.
- `goldenMeanStreak` now resets on leaving the Golden Mean and in `resetWorld` (it never reset before).

### Broken or unfinished
- Playtime is not saved between sessions; Vibe Pack drawer and audio are later milestones (tapping the clock currently drops an item).

### Next
- Run `node tests/physics.test.js`, `node tests/crowd.test.js` and `node tests/main.test.js`; fix any failures.
- Open `index.html` and check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

### Watch out for
- Tuning: by hand estimate, even a 4-figure wave (mass `1.0` each) tips an unattended beam (about `1.5` torque tips it). Consider `SILHOUET
[...rest of STATE.md cut...]

## Recent decisions
None recorded yet.

## Files named in the task
- `js/renderer.js` (code, 63269 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
