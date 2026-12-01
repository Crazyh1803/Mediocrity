# Task: Keep crowd on both sides of the plank

Fix the living crowd so it stays on the plank and never walks off either side. Some members may jump off the side, but only deliberately, and they must land and stay in the playable area. Walkers that reach a plank edge should turn back, jump, or stop, depending on their behaviour. None should silently vanish. The crowd must be able to occupy both sides of the plank and move between them. Look at js/crowd.js and js/physics.js first, since the earlier fix apparently did not cover the edge case on the other side. Find the cause of the one-sided disappearance and fix it at the source, not by hiding the sprites. Constraints: keep the diff minimal, don't change unrelated systems or the save format, add no new dependencies. Done when: the project's tests pass, and a new test or headless check shows agents walking to both edges without leaving the plank, with an explicit jump-off case that lands on the ground and remains in the scene. Report what caused the one-sided loss and how it is verified.

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. From Milestone 2, commute waves, crowd physics, silhouette drawing and tests are done in code; overachiever, object interaction, cleanup crew and random gestures are left. Plan 181 added item impact sounds and the plank-side crowd (crossing, occupancy limit, jumping); side members don't appear in the game yet (`populateSides` is not called). Design choices are in `decisions.md`. Neither the HUD nor the tests have been run yet (execution was not permitted).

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
- Jumping off the plank (plan 181 step 7): when a mid-crossing stop ends, `JUMP_CHANCE` (0.3) sends the member of
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` walks past it and is removed beyond `DESPAWN_MARGIN`, `standing` holds still. `Crowd.update` and the crowd mass readouts i…
- Plan 181: plank-side crowd, occupancy and jumping: **Side model:** `side` (`left`/`right`/`plank`) and `offBeam` follow x; the plank edges count as plank. Side members cycle through `idle`, `crossing`, `on-plank` (a stop on the way) and…
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).

## Files named in the task
- `js/crowd.js` (code, 23954 bytes, tags: js)

- `js/physics.js` (code, 29817 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
