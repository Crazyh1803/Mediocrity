# Task: Gestures and pose tests

Write tests for the new crowd behaviour in the existing test setup (see tests/ for the current style and runner; use the project's TEST_CMD). Cover: no two figures on a side within MIN_SPACING after hangouts; MAX_ON_PLANK still holds; pose states time out back to idle; hopping over an object returns the figure to a valid plank x; figures do not get stuck in a pose forever; existing crossing tests still pass. Do not change game code unless a test exposes a real bug. If one does, fix it and say so in your report.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 199: Plan 196, step 3: Draw poses and idle movements (claude_code, sonnet; done)
Asked: In js/renderer.js, draw the new pose states from the crowd model (added in the previous step) by changing each figure's limb or body angles; do not add image assets. Add idle movement in the draw code: a slow sway or breathing bob, a small head or arm shuffle, and occasional looking side to side, driven by a per-figure phase so figures do not move in unison. Read the movement values from js/config.js. Keep draw cost low for the current figure count. Do not change crowd.js logic.
Files changed: `STATE.md`, `js/config.js`, `js/renderer.js`, `tests/renderer.test.js`
Agent's report:
```
The renderer now draws all five poses and moves standing figures, but **I haven't run any tests or seen it in a browser**: `node` needs approval, which this run couldn't get. `js/crowd.js` is unchanged.

## What changed
| File | Change |
|---|---|
| `js/renderer.js` | **Poses:** arms up, leaning, hands on hips, sitting and arms folded, using two-segment arms and angled legs and body. |
| | **Idle movement:** still figures sway, breathe, shuffle their arms and now and then look both ways. Each has its own phase and pace. |
| | **Hangout and posing figures:** they now stand on the ground beside the plank, and their legs swing while they stroll. |
| `js/config.js` | Added `Config.CROWD.POSE_SHAPES` (pose angles) and `Config.CROWD.IDLE_MOTION` (movement speeds and sizes). |
| `tests/renderer.test.js` | Added 5 tests for pose shapes, arm and sitting height, out-of-step movement, looking, and walkers. Extended the ground test to `hanging-out` and `posing`. |
| `STATE.md` | Updated status and next steps. |

Walking, jumping and soft-reset sliding figures get no idle movement. Each figure still takes four draw calls and no images, with a little extra maths for still ones.

## Still open
- **Run the tests:** start with `node tests/renderer.test.js`, then the `physics`, `crowd`, `main`, `sound` and `sound_mapping` suites in `tests/`.
- **Poses won't show much in the game yet:** `Crowd.populateSides` still isn't called, so there are no side members to hang out or pose. Figures left standing after a jump should show the idle movement.
- **Visual check:**
  - "Arms folded" may be hard to read, since the arms are the same ink colour as the body and only the elbows stick out.
  - At the smallest figure size, the head turn and breathing are only about a pixel or less.
  - On narrow screens, where side figures already overlap, sitting legs may add to it.
- **Pose changes are instant:** there's no easing between poses.
```

### Run 200: Plan 196, step 4: Crowd interaction with plank objects (claude_code, sonnet; done)
Asked: Make crowd figures interact with objects on the plank. Read js/physics.js and js/main.js to see how the objects on the plank are stored and where their positions are. Add to js/crowd.js: a crosser or commuter on the plank hops over a small object that is in its path (a short jump arc that stays on the plank); a figure can lean on or stand next to a larger object (use the 'posing' state with a lean pose, held for a random time, then back to on-plank or idle). Wire the object list in from main.js the same way the crowd already gets its beam x values, without making crowd.js depend on physics internals. Put size thresholds and chances in js/config.js. Do not change the crossing rules or MAX_ON_PLANK.
Files changed: `STATE.md`, `js/config.js`, `js/crowd.js`, `js/main.js`, `js/renderer.js`, `tests/crowd.test.js`, `tests/main.test.js`, `tests/renderer.test.js`
Agent's report:
```
Crowd figures now hop over small items and can lean on larger ones, but **none of it has been run**: `node` needs approval in this run. I haven't seen it in a browser either.

## What changed
| File | Change |
|---|---|
| `js/crowd.js` | **Hop:** a crosser or commuter reaching a small item may jump it in a short arc that takes off and lands on the plank. **Lean:** beside a large item, a figure may switch to `posing` with the lean pose for a random time, then go back to `on-plank` or `idle`. `update()` takes the item list as plain `{ id, x, radius }`. |
| `js/main.js` | Passes the items resting on the plank into `Crowd.update`, alongside the beam tilt. Falling items are left out. |
| `js/config.js` | Added size thresholds, hop and lean chances, hop height and clearance, lean reach, pose and duration. |
| `js/renderer.js` | A few lines, outside the files you named, so the hop shows on screen. |
| `tests/crowd.test.js`, `main.test.js`, `renderer.test.js` | New tests for hopping, leaning, the wiring and drawing, including a long seeded run that checks spacing and the occupancy limit. |
| `STATE.md` | Updated status and next steps. |

## How it behaves
- **Sizes:** light items are hopped; medium and heavy ones can be leaned on. Each figure considers an item once per trip.
- **Crossing rules:** `MAX_ON_PLANK` is unchanged, and a leaning crosser still counts toward it.
- **One stop per crossing:** a lean uses up the crosser's stop, so it happens only if the crosser is already stopped there or still has a stop to make. The stop moves beside the item.
- **Stops during a hop:** if a crosser's stop falls inside a hop, it stops on landing instead.
- **Blocked landing:** a crosser doesn't hop if someone ahead is in the way, and walks through the item unless the way clears in time.

## Left open
- **Run the tests:** all six files in `tests/`, including the pose drawing tests from the last run.
- **Walkers don't hop:** you asked for crossers and commuters, so commuters who turn back at a plank end (state `walking`) walk through items. That is probably most of the figures after their first leg; including them is a small change.
- **No leaning in the game yet:** `Crowd.populateSides` still isn't called, so there are no crossers, and commuters don't lean. Only the hop will show.
- **Visual check:** items are drawn over figures and have minimum pixel sizes, so check that the hop height and lean distance look right, especially on a phone-sized screen.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. From Milestone 2, commute waves, crowd physics, silhouette drawing, plank-side crowd (crossing, occupancy limit, jumping, hangout, poses), item hop/lean and tests are done in code; overachiever and cleanup crew are left. Side members don't appear in the game yet (`populateSides` is not called). Design choices are in `decisions.md`. All 6 suites (131 tests) last passed before the pose drawing change; pose drawing, idle movement, item hop/lean and their new tests have not been run.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

### Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends; `leaving` stops at its end, then jumps off (`JUMP_CHANCE`) and stands on the ground, or turns back as `walking`. `update()` removes nobody. It also runs commute waves (4-7 `leaving` figures every 12-18 s from the centre, alternating ends, topping the plank up to at most `WAVE_SIZE_MAX` walkers/commuters). Soft reset slides off only figures on the plank; ground and airborne ones carry over. Tests (`node tests/crowd.test.js`) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Plank sides (plan 181 step 4): every figure has `side` (`left`/`right`/`plank`, from x against `Config.CROWD.PLANK_LEFT_X`/`PLANK_RIGHT_X`, which also set the beam ends). `STATES` adds `idle`, `crossing`, `on-plank`, `jumping`; all but `jumping` weigh when on the plank. `Crowd.populateSides` adds `SIZE_PER_SIDE` (4) idle figures per side; the game does not call it yet.
- Crossing (plan 181 step 5, `Crowd.update`): after a random wait (`CROSS_WAIT_*`) the idle member nearest the plank walks to a free spot across. No passing, so crossers keep `MIN_SPACING`: they share one direction and queue, each side can hold all 8 (`0.32` units out), and crossings take turns with commute waves. Nothing sets off while a `walking` figure exists or one not mid-crossing (commuters aside) is on the plank. If both front spots are taken, one side steps back (deadlock found by run 192). Crossers still step down to the ground past the far end.
- Plank occupancy & jumping (plan 181 steps 6-7): a crosser may stop once (`PLANK_STOP_CHANCE`, `on-plank` for `PLANK_STAY_*` seconds), then walks on or jumps (`JUMP_CHANCE`, ballistic arc to `PHYSICS.GROUND_Y` via `Physics.createJumpArc`). At m
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` jumps off there or turns back (see "Staying on the plank"), `standing` holds still. `Crowd.update` and the crowd mass read…
- Plan 181: plank-side crowd, occupancy and jumping: **Side model:** `side` (`left`/`right`/`plank`) and `offBeam` follow x; the plank edges count as plank. Side members cycle through `idle`, `crossing`, `on-plank` (a stop on the way) and…
- Staying on the plank (run 194): **No removal:** `Crowd.update` never removes a figure. Only a soft reset does, and only for those on the plank.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
