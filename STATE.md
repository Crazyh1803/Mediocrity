# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written, with player-facing Slacker/Overachiever drift labels removed. From Milestone 2, commute waves, crowd physics, silhouette drawing (poses and idle movement), plank-side crowd (crossing, occupancy limit, jumping, hangouts, poses), plank item hop/lean and tests are done in code; overachiever figure and cleanup crew are left. Side members don't appear in the game yet (`populateSides` is not called). Design choices are in `decisions.md`. All 6 suites (131 tests) last passed before the pose drawing change; pose/idle drawing, item hop/lean and the new tests in `tests/crowd.test.js`, `main.test.js` and `renderer.test.js` have not been run.

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

## Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends; `leaving` stops at its end, then jumps off (`JUMP_CHANCE`) and stands on the ground, or turns back as `walking`. `update()` removes nobody. It also runs commute waves (4-7 `leaving` figures every 12-18 s from the centre, alternating ends, topping the plank up to at most `WAVE_SIZE_MAX` walkers/commuters). Soft reset slides off only figures on the plank; ground and airborne ones carry over. Tests (`node tests/crowd.test.js`) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Plank sides (plan 181 step 4): every figure has `side` (`left`/`right`/`plank`, from x against `Config.CROWD.PLANK_LEFT_X`/`PLANK_RIGHT_X`, which also set the beam ends). `STATES` adds `idle`, `crossing`, `on-plank`, `jumping`; all but `jumping` weigh when on the plank. `Crowd.populateSides` adds `SIZE_PER_SIDE` (4) idle figures per side; the game does not call it yet.
- Crossing (plan 181 step 5, `Crowd.update`): after a random wait (`CROSS_WAIT_*`) the idle member nearest the plank walks to a free spot across. No passing, so crossers keep `MIN_SPACING`: they share one direction and queue, each side can hold all 8 (`0.32` units out), and crossings take turns with commute waves. Nothing sets off while a `walking` figure exists or one not mid-crossing (commuters aside) is on the plank. If both front spots are taken, one side steps back (deadlock found by run 192). Crossers still step down to the ground past the far end.
- Plank occupancy & jumping (plan 181 steps 6-7): a crosser may stop once (`PLANK_STOP_CHANCE`, `on-plank` for `PLANK_STAY_*` seconds), then walks on or jumps (`JUMP_CHANCE`, ballistic arc to `PHYSICS.GROUND_Y` via `Physics.createJumpArc`). At most `MAX_ON_PLANK` (4) side members are on or heading onto the plank (`Crowd.getOccupancy`); commuters don't count. Nobody sets off, queues or starts a wave mid-jump.
- Crowd hangouts & poses (`js/crowd.js`, `Config.CROWD`): `STATES` adds `hanging-out` and `posing` (both weigh on the plank). Idle side members not ready to cross may walk to a clear spot on their side (nearer or further from the plank) or, when the plank is free, gather within `HANGOUT_MIDDLE_RANGE` of the plank middle (counted in `MAX_ON_PLANK`, holding crossings/waves until they return home), keeping `MIN_SPACING` and strict no-passing. Idle side members may enter `posing` with `figure.pose` from `Config.CROWD.POSES` for `POSE_DURATION_*` s; `on-plank` and staying `hanging-out` figures may also hold `figure.pose`.
- Crowd and items: `js/main.js` passes resting items as `{ id, x, radius }` to `Crowd.update(crowd, dt, theta, objects)`. Crossers and commuters (not `walking`) may hop items up to `SMALL_OBJECT_MAX_RADIUS` (light), drawn from `figure.lift`. Items from `LARGE_OBJECT_MIN_RADIUS` (medium, heavy) can be leaned on (`posing` + `figure.lean`) by a crosser at or due its stop, or an idle figure on the plank, so leaning won't show until `populateSides` is called.
- Crowd weight in physics: `Physics.step(world, dt, crowd)` and `computeTorque(world, crowd)` take an optional `Mediocrity.Crowd` crowd (total mass at its centre of mass); `computeTorque` also returns `totalMass` and `centerOfGravity`. The caller runs `Crowd.update`.
- Crowd in the game loop (`js/main.js`): created on start, updated each fixed step (held while paused or soft-resetting), passed to `Physics.step`. `world.crowd` shares `crowd.figures`, so figures draw, slide off on soft reset and weigh once. Fresh crowd after a soft reset or `app.restart()` (no UI calls it). Tests: `node tests/main.test.js`.
- Crowd drawing (`drawCrowd` in `js/renderer.js`): small ink figures (head, body, arms, legs), height `beamLength * 0.04` (min 18 px). `walking`/`leaving`/`crossing` and moving `hanging-out` swing legs and arms by distance walked. Still figures draw `figure.pose` (`Config.CROWD.POSE_SHAPES`) and sway, breathe, shuffle arms and look side to side, each on its own phase (`Config.CROWD.IDLE_MOTION`). `hanging-out`/`posing` stand on the ground past the plank ends. Draw order: ground, plank, jumpers; items still draw over the crowd. Not yet seen in a browser.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble (the drifting side pulses; no side name labels), status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests pass; not yet heard in a browser. No default material: an unknown one is silent.
- `tests/physics.test.js` covers torque, damping, mass tiers, zones, soft reset, playtime clock, jump arcs, and classic-script/`file://` checks on `index.html` and `js/*.js`; `goldenMeanStreak` resets on leaving the Golden Mean and in `resetWorld`.

## Broken or unfinished
- Crowd, not started: overachiever figure (one brisk walker to `x = ±0.92` who stands there), cleanup crew (carry off expired items).
- Playtime is not saved between sessions; Vibe Pack drawer and audio beyond impact sounds are later milestones (tapping the clock currently drops an item).

## Next
- Run all 6 suites in `tests/`; check poses, idle movement and item hops in a browser (`arms-folded` may be hard to read as an ink silhouette; hop height against the drawn items).
- Open `index.html` and check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

## Watch out for
- Tuning: by hand estimate, even a 4-figure wave (mass `1.0` each) tips an unattended beam (about `1.5` torque tips it). Consider `SILHOUETTE_MASS` near `0.2`.
- Keep `world.crowd === crowd.figures`: soft reset only slides off `world.crowd`.
- Before calling `populateSides` in the game: walkers block crossings, and crossers leave the plank at the far end, which conflicts with "never walk off". On portrait screens the side spots are squeezed to about a third of their spacing, so figures there overlap.
- Commuters ignore `MIN_SPACING` and `MAX_ON_PLANK`: they overlap each other and walk through waiting side members. An `on-plank` or `standing` figure spawned directly on the plank never leaves or jumps, and blocks crossings.
- Seen by reading `crowd.js`, not reproduced: a `standing` commuter at the front of a side stops that side crossing, and `makeRoom` ignores `standing` figures, so idle ones could walk through them. Needs side members plus commuters, so settle before calling `populateSides`.
- Walkers now stay aboard at `1.0` each, so they can drift out of balance and trigger a soft reset (as can 4 crossers on one half).
- The level bubble moves toward the heavy (low) side so it points at the active zone, unlike a real spirit level.
- `slackers`/`overachievers` remain as internal zone ids (`config.js`, `physics.js`, `data.js`, `hud.js`, tests); they are not shown to players.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #202 Plan 196, step 6: Update project notes: gemini, done; decisions.md
- #201 Plan 196, step 5: Gestures and pose tests: claude_code, done; tests/crowd.test.js
- #200 Plan 196, step 4: Crowd interaction with plank objects: claude_code, done; js/config.js, js/crowd.js, js/main.js +4 more
- #199 Plan 196, step 3: Draw poses and idle movements: claude_code, done; js/config.js, js/renderer.js, tests/renderer.test.js
- #198 Plan 196, step 2: Crowd idle poses and hangout states: gemini, done; js/config.js, js/crowd.js, tests/crowd.test.js
- #197 Plan 196, step 1: Remove overachiever and slacker texts: claude_code, done; js/data.js, js/hud.js, notes/ui_copy.md
- #196 Plan: In Plans #181 and #193 we discussed how the living crowd wou: claude_code, done
- #195 Plan 193, step 2: Independent review: gemini, done
