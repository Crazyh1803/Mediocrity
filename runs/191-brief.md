# Task: Update project state notes

Update STATE.md and decisions.md to record the plank-side crowd model, the jump and occupancy rules, and the item impact sound design. Keep the edit short and in the existing style.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 189: Plan 181, step 8: Draw crowd on both sides and the plank (claude_code, sonnet; done)
Asked: Update js/renderer.js so crowd members draw on the left side, the right side, on the plank and in mid-air during a jump. Sort by depth so people on the plank overlap the wood correctly and jumpers draw above the ground. Use the existing sprite or placeholder code path. Do not change the backdrop or wood-grain assets.
Files changed: `STATE.md`, `js/renderer.js`, `tests/renderer.test.js`
Agent's report:
```
The renderer now draws crowd members on both sides, on the plank and mid-jump, but **none of it has been run**. The test command needed approval, so I only checked the code and the new tests by reading them. I haven't seen it in a browser either.

**You also won't see side members or jumps in the game yet**, because nothing calls `Crowd.populateSides`. This task covered only the drawing, so I didn't add that call.

## What changed in `js/renderer.js`
| Where | How it draws |
|---|---|
| Left and right sides | Upright on the drawn ground at any beam tilt, including on portrait screens where the ground sits lower. |
| On the plank | On the wooden deck, tilting with the beam, after the wood. |
| Stepping on or off | Moves smoothly between ground and deck within 0.04 units of a plank end. |
| Jumping | Follows the existing arc, shifted to start on the deck and end on the drawn ground, turning upright as it falls. |
| Draw order | Ground figures first, then the plank, then jumpers. Within a group, figures lower on screen draw in front. |
| Crossing | Arms and legs now swing, as they do for walkers. |

It uses the same stick-figure drawing code as before, and the backdrop and wood-grain assets are unchanged. Commuters walking off an end still fade out level with the beam.

## Other files
- **`tests/renderer.test.js` (new):** covers positions, the step between ground and deck, the jump path and draw order.
- **`js/renderer.js` export:** `drawCrowd` is now exposed so the tests can call it.
- **`STATE.md`:** updated.

## Left open
- **Run the tests:** `node --test tests/renderer.test.js tests/crowd.test.js tests/physics.test.js tests/main.test.js tests/sound.test.js tests/sound_mapping.test.js`
- **Portrait screens:** there is little room past the plank ends, so I squeezed the side spots closer together to keep everyone visible. Figures there will overlap.
- **Steep step:** at the raised end of a tilted beam, a figure climbs a long way over a short distance. Check that it looks acceptable.
- **Items:** dropped objects still draw over the crowd, including jumpers.
- **Soft reset:** once side members are in the game, a reset would make them jump from the ground to the beam line and slide. Fixing that means changing `js/physics.js`.
- **Review:** no independent review was run.
```

### Run 190: Plan 181, step 9: Crowd behaviour tests (claude_code, sonnet; done)
Asked: Write tests for the crowd side model, crossing, occupancy limit, spacing and jump landing in js/crowd.js and js/physics.js, using the project's existing test setup. Cover a full plank with waiting members and a member that jumps and lands on the correct side. Do not change game logic to pass tests without reporting it.
Files changed: `STATE.md`, `tests/crowd.test.js`, `tests/physics.test.js`
Agent's report:
```
I added the crowd and jump tests, but **none of them have been run**: `node --test tests/*.test.js` needed approval I couldn't get. I checked the new tests by reading them against the game code, so treat them as unverified. I didn't change any game logic.

## New tests
| Behaviour | What's checked |
|---|---|
| Side model | `side`, `offBeam`, weight and occupancy stay correct through a whole crossing, both ways. |
| Occupancy | A member counts from setting off until stepping off the far edge; commuters don't count. |
| Full plank | Four are held on the plank and two queue at the edge. The fifth sets off only when a place frees up, and the member on the other side waits until all six are across. Runs from both sides. |
| Spacing | Members keep the minimum gap through the full-plank scenario and at every landing in the long runs. |
| Jump landing | From either starting side, onto either half and at both tilt directions, the member lands on the nearer side, becomes idle and can cross back. |
| Jump limits | A jump is refused if someone ahead hasn't passed the landing spot. Only one member jumps at a time, and nobody sets off or starts a commute wave mid-jump. |
| Long runs | Five seeded 30-minute simulations check every landing's side and position, with jumps to both sides. |
| Arc (`js/physics.js`) | It lands exactly on target from different heights, and with no upward speed it only falls. |

## Files changed
- **`tests/crowd.test.js`:** new behaviour tests, plus a fix to one older test, "despawning one figure does not skip the others". By my reading it would fail because it compares a list created inside the test sandbox with an ordinary one, which strict comparison rejects. Its checks are otherwise the same.
- **`tests/physics.test.js`:** two jump arc tests.
- **`STATE.md`:** notes where the new tests are and that they haven't been run.

## Left open
- **Run the tests:** `node --test tests/crowd.test.js tests/physics.test.js tests/renderer.test.js tests/main.test.js tests/sound.test.js tests/sound_mapping.test.js`
- **If something fails:** it could be a mistake in a test or a real game bug. I found no game bug by reading, but that doesn't rule one out.
- **Not visible in the game yet:** nothing calls `Crowd.populateSides`, so these behaviours only happen in tests.
- **Review:** no independent review was run.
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
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

### Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends, `leaving` despawns past the margin. `update()` also runs commute waves (4-7 `leaving` figures every 12-18 s, from the centre toward one end, staggered 0.2-0.5 s). Tests (`node tests/crowd.test.js`, never run) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Plank sides (plan 181 step 4): every figure has `side` (`left`/`right`/`plank`, from x against `Config.CROWD.PLANK_LEFT_X`/`PLANK_RIGHT_X`, which also set the beam ends). `STATES` adds `idle`, `crossing`, `on-plank`, `jumping`; all but `jumping` weigh when on the plank. `Crowd.populateSides` adds `SIZE_PER_SIDE` (4) idle figures per side; the game does not call it yet.
- Crossing (plan 181 step 5, `Crowd.update`): after a random wait (`CROSS_WAIT_*`) the idle member nearest the plank walks to a free spot across. No passing, so crossers keep `MIN_SPACING`: they share one direction and queue, each side can hold all 8 (`0.32` units out), and crossings take turns with commute waves. Nothing sets off while a `walking` figure exists or one not mid-crossing (commuters aside) is on the plank. Tests never run.
- Plank occupancy (plan 181 step 6): a crosser may stop once (`PLANK_STOP_CHANCE`, `on-plank` for `PLANK_STAY_*` seconds); those behind wait. At most `MAX_ON_PLANK` (4) side members are on or heading onto the plank (`Crowd.getOccupancy`); commuters don't count. Ready members of the crossing side queue at its edge and all set off before the turn changes; otherwise the longest-waiting member's side goes next. Waiters on the other side stay put, leaving room for arrivals. New tests never run.
- Jumping off the plank (plan 181 step 7): when a mid-crossing stop ends, `JUMP_CHANCE` (0.3) sends the member off the nearer end on a ballistic arc (`Physics.createJumpArc`, `DROP_GRAVITY`) to `PHYSICS.GROUND_Y`, then it is `idle` there. It walks on instead if the landing spot is not clear or someone is airborne. Nobody
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` walks past it and is removed beyond `DESPAWN_MARGIN`, `standing` holds still. `Crowd.update` and the crowd mass readouts i…

## Files named in the task
### `STATE.md`
```
# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. From Milestone 2, commute waves, crowd physics, silhouette drawing and tests are done in code; overachiever, object interaction, cleanup crew and random gestures are left. Neither the HUD nor the tests have been run yet (execution was not permitted).

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

## Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends, `leaving` despawns past the margin. `update()` also runs commute waves (4-7 `leaving` figures every 12-18 s, from the centre toward one end, staggered 0.2-0.5 s). Tests (`node tests/crowd.test.js`, never run) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Plank sides (plan 181 step 4): every figure has `side` (`left`/`right`/`plank`, from x against `Config.CROWD.PLANK_LEFT_X`/`PLANK_RIGHT_X`, which also set the beam ends). `STATES` adds `idle`, `crossing`, `on-plank`, `jumping`; all but `jumping` weigh when on the plank. `Crowd.populateSides` adds `SIZE_PER_SIDE` (4) idle figures per side; the game does not call it yet.
- Crossing (plan 181 step 5, `Crowd.update`): after a random wait (`CROSS_WAIT_*`) the idle member nearest the plank walks to a free spot across. No passing, so crossers keep `MIN_SPACING`: they share one direction and queue, each side can hold all 8 (`0.32` units out), and crossings take turns with commute waves. Nothing sets off while a `walking` figure exists or one not mid-crossing (commuters aside) is on the plank. Tests never run.
- Plank occupancy (plan 181 step 6): a crosser may stop once (`PLANK_STOP_CHANCE`, `on-plank` for `PLANK_STAY_*` seconds); those behind wait. At most `MAX_ON_PLANK` (4) side members are on or heading onto the plank (`Crowd.getOccupancy`); commuters don't count. Ready members of the crossing side queue at its edge and all set off before the turn changes; otherwise the longest-waiting member's side goes next. Waiters on the other side stay put, leaving room for arrivals. New tests never run.
- Jumping off the plank (plan 181 step 7): when a mid-crossing stop ends, `JUMP_CHANCE` (0.3) sends the member off the nearer end on a ballistic arc (`Physics.createJumpArc`, `DROP_GRAVITY`) to `PHYSICS.GROUND_Y`, then it is `idle` there. It walks on instead if the landing spot is not clear or someone is airborne. Nobody sets off, queues up or starts a wave mid-jump. `Crowd.update(crowd, dt, theta)` takes the beam tilt for take-off height. Landed members keep `y` until back on the plank. Behaviour tests for sides, occupancy, a full plank and landings are in `tests/crowd.test.js`, arc tests in `tests/physics.test.js`; never run.
- Crowd weight in physics: `Physics.step(world, dt, crowd)` and `computeTorque(world, crowd)` take an optional `Mediocrity.Crowd` crowd (total mass at its centre of mass); `computeTorque` also returns `totalMass` and `centerOfGravity`. The caller runs `Crowd.update`.
- Crowd in the game loop (`js/main.js`): created on start, updated each fixed step (held while paused or soft-resetting), passed to `Physics.step`. `world.crowd` shares `crowd.figures`, so figures draw, slide off on soft reset and weigh once. Fresh crowd after a soft reset or `app.restart()` (no UI calls it). Tests: `node tests/main.test.js`.
- Crowd drawing (`drawCrowd` in `js/renderer.js`): small ink figures (head, body, arms, legs), height `beamLength * 0.04` (min 18 px). `walking`/`leaving`/`crossing` swing legs and arms by distance walked; other states hold a still pose. Commuters stay in line with the beam and fade out past an end. Other side figures stand upright on the drawn ground (`layout.groundY`; spots squeezed to fit narrow screens) and step up to the deck within `MIN_SPACING` of an end (steep at the raised end). Jump arcs are shifted to run from the deck to that ground. Draw order: ground, plank, jumpers; items still draw over the crowd. Tests: `node tests/renderer.test.js`, never run; not yet seen in a browser.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests: `node tests/sound.test.js` (game wiring) and `node tests/sound_mapping.test.js` (item mapping, parameters, unknown input, mute), never run; not yet heard in a browser. No default material: an unknown one is silent.

- `tests/physics.test.js` (`node tests/physics.test.js`, no dependencies): torque, damping, mass tiers, zones, soft reset, playtime clock, and classic-script/`file://` checks on `index.html` and `js/*.js`.
- `goldenMeanStreak` now resets on leaving the Golden Mean and in `resetWorld` (it never reset before).

## Broken or unfinished
- Crowd, not started: overachiever (one brisk walker to `x = ±0.92` who stands there), object interaction (hop over small items, sometimes lean on larger ones), cleanup crew (carry off expired items), random gestures.
- Playtime is not saved between sessions; Vibe Pack drawer and audio beyond impact sounds are later milestones (tapping the clock currently drops an item).

## Next
- Run `node tests/physics.test.js`, `node tests/crowd.test.js`, `node tests/renderer.test.js`, `node tests/main.test.js`, `node tests/sound.test.js` and `node tests/sound_mapping.test.js`; fix any failures.
- Open `index.html` and check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

## Watch out for
- Tuning: by hand estimate, even a 4-figure wave (mass `1.0` each) tips an unattended beam (about `1.5` torque tips it). Consider `SILHOUETTE_MASS` near `0.2`.
- Keep `world.crowd === crowd.figures`: soft reset only slides off `world.crowd`.
- Before calling `populateSides` in the game (no plan 181 step clearly does): soft reset would also slide side figures (they would jump from the ground to the beam line), and the fresh crowd after it needs populating too. On portrait screens the side spots are squeezed to about a third of their spacing, so figures there overlap.
- Commuters ignore `MIN_SPACING` and `MAX_ON_PLANK`: they overlap each other and walk through waiting side members. An `on-plank` or `standing` figure spawned directly on the plank never leaves or jumps, and blocks crossings.
- A crosser weighs `1.0`; up to 4 on one half of the plank would tip the beam (see tuning above).
- The level bubble moves toward the heavy (low) side so it matches the zone names, unlike a real spirit level.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #190 Plan 181, step 9: Crowd behaviour tests: claude_code, done; tests/crowd.test.js, tests/physics.test.js
- #189 Plan 181, step 8: Draw crowd on both sides and the plank: claude_code, done; js/renderer.js, tests/renderer.test.js
- #188 Plan 181, step 7: Jumping off the plank: claude_code, done; js/config.js, js/crowd.js, js/main.js +2 more
- #187 Plan 181, step 6: Plank occupancy and spacing: claude_code, done; js/config.js, js/crowd.js, tests/crowd.test.js
- #186 Plan 181, step 5: Crossing the plank between sides: claude_code, done; js/config.js, js/crowd.js, tests/crowd.test.js
- #185 Plan 181, step 4: Plank sides and crowd side model: claude_code, done; js/config.js, js/crowd.js, js/physics.js +1 more
- #184 Plan 181, step 3: Sound mapping tests: claude_code, done; tests/sound.test.js, tests/sound_mapping.test.js
- #183 Plan 181, step 2: Item impact sounds on drop: claude_code, done; index.html, js/config.js, js/data.js +3 more
```

### `decisions.md`
```
# Decisions

## Milestone 2: crowd, first part (commute waves)
- **State machine:** `walking` turns around at a beam end, `leaving` walks past it and is removed beyond `DESPAWN_MARGIN`, `standing` holds still. `Crowd.update` and the crowd mass readouts ignore other states (physics sets `sliding` during a soft reset).
- **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- **Wave timing:** every 12-18 s, 4-7 `leaving` figures share one random direction and enter 0.2-0.5 s apart. At most one new wave per update step. The timer is held during a soft reset, which also drops the pending wave; a fresh crowd follows.
- **Wave entry point:** figures start at the beam centre. The brief (section 4) says they start at one end and cross to the other.
- **Mass model:** each figure weighs `1.0` (`SILHOUETTE_MASS`) and counts only while on the beam and not sliding. The game shares `crowd.figures` as `world.crowd`, so each is weighed once; a separate crowd passed to physics counts as total mass at its centre of mass. Tuning is open (see `STATE.md`).
```

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
