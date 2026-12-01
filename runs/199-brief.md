# Task: Draw poses and idle movements

In js/renderer.js, draw the new pose states from the crowd model (added in the previous step) by changing each figure's limb or body angles; do not add image assets. Add idle movement in the draw code: a slow sway or breathing bob, a small head or arm shuffle, and occasional looking side to side, driven by a per-figure phase so figures do not move in unison. Read the movement values from js/config.js. Keep draw cost low for the current figure count. Do not change crowd.js logic.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 197: Plan 196, step 1: Remove overachiever and slacker texts (claude_code, sonnet; done)
Asked: Remove the 'overachiever' and 'slacker' text labels from the game. Start with the SLACKERS and OVERACHIEVERS entries in js/config.js (around line 168), then find and remove where they are drawn or used (grep js/ for 'slacker', 'overachiev', 'SLACKERS', 'OVERACHIEVERS') and any copy of them in notes/ui_copy.md. Change nothing else. Keep the diff minimal. Run the existing tests and report them.
Files changed: `STATE.md`, `js/data.js`, `js/hud.js`, `notes/ui_copy.md`
Agent's report:
```
I removed "The Slackers" and "The Overachievers" labels from the game, but **I couldn't run the tests**: `node` needs approval, which this non-interactive run can't get.

## What changed
| File | Change |
|---|---|
| `js/hud.js` | Removed `drawDriftTag` and its two calls, which drew the labels under the level bar. Also removed `driftDepth` and `UI_FONT`, which only the tags used, and took the two names out of a comment. |
| `js/data.js` | Removed the two `label` strings. |
| `notes/ui_copy.md` | Removed "(The Slackers)" and "(The Overachievers)". |
| `STATE.md` | Updated the HUD description and test status, and noted that the internal ids remain. |

The whole tag is gone, including its pill outline and coloured dot, since they only framed the text. The drifting side of the level bar still pulses. "Left Drift", "Right Drift", their descriptions, the status whispers and "The Golden Mean" are unchanged.

## `js/config.js` left unchanged
The `SLACKERS` and `OVERACHIEVERS` entries you pointed to aren't display text. They're internal zone ids that `physics.js` and `hud.js` use to detect drift, highlight the drifting side and pick the whisper, and `tests/physics.test.js` expects them. Removing them would break that behaviour. If you also want the names gone from the code, renaming them (for example to `left_drift` and `right_drift`) would be a separate small change.

## Still open
- **Tests:** run these six; none has been run against this change:
  - `node tests/physics.test.js`
  - `node tests/crowd.test.js`
  - `node tests/renderer.test.js`
  - `node tests/main.test.js`
  - `node tests/sound.test.js`
  - `node tests/sound_mapping.test.js`
- **Visual check:** open `index.html` and tilt the beam to each side to confirm no tag appears. A search of `js/` and `tests/` found no remaining references to the removed code.
- **Unbuilt crowd feature:** `STATE.md` still lists an "overachiever" walker as not started. It's a planned behaviour rather than a text label, so I left it.
```

### Run 198: Plan 196, step 2: Crowd idle poses and hangout states (gemini; done)
Asked: In js/crowd.js, add figure behaviours for when a side member is not crossing. (a) Hangout: an idle figure on a side may walk to and stay in a spot nearer the plank or further from it, and figures may gather at the plank middle, without ever overlapping the MIN_SPACING rule or breaking the no-passing and MAX_ON_PLANK rules. (b) Poses: add a 'posing' state (or a pose field on idle/on-plank figures) for a random pose chosen from a small set (e.g. arms up, leaning, hands on hips, sitting, arms folded), held for a random time, then back to idle. Put all tunables (chances, durations, pose list) in js/config.js under Config.CROWD. Keep update() pure of rendering. Document the new states in the header comment of crowd.js. Do not change the crossing logic.
Files changed: `STATE.md`, `js/config.js`, `js/crowd.js`, `tests/crowd.test.js`
Agent's report:
```
Testing the existing `tests/crowd.test.js` suite against the new hangout and pose implementation.
Re-running `tests/crowd.test.js` after reserving the front-most arrival spot during side hangouts.
Re-running `tests/crowd.test.js` after letting newly landed jumpers settle on their landing step before `makeRoom` steps back.
Re-running the full `tests/crowd.test.js` suite (50 tests).
Added hangout and pose behaviours for non-crossing side members in [crowd.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/crowd.js), configured via [config.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/config.js), and covered by tests in [crowd.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/crowd.test.js).

### What changed
| File | Change |
|---|---|
| [config.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/config.js) | Added hangout and pose tunables under `Config.CROWD`: `HANGOUT_WAIT_MIN_SEC`, `HANGOUT_WAIT_MAX_SEC`, `HANGOUT_CHANCE`, `HANGOUT_MIDDLE_CHANCE`, `HANGOUT_MIDDLE_RANGE`, `HANGOUT_STAY_MIN_SEC`, `HANGOUT_STAY_MAX_SEC`, `POSES` (`['arms-up', 'leaning', 'hands-on-hips', 'sitting', 'arms-folded']`), `POSE_WAIT_MIN_SEC`, `POSE_WAIT_MAX_SEC`, `POSE_CHANCE`, `POSE_DURATION_MIN_SEC`, `POSE_DURATION_MAX_SEC`. |
| [crowd.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/crowd.js) | Added `STATES.HANGING_OUT` (`'hanging-out'`) and `STATES.POSING` (`'posing'`), included both in `WEIGHTED_STATES`, and documented them in the header comment. Implemented side hangouts (walking nearer or further from the plank within the clear neighbour interval while keeping the front-most arrival spot open), plank-middle gathering (front-most side member walking into `[-HANGOUT_MIDDLE_RANGE, +HANGOUT_MIDDLE_RANGE]` when the plank is free, counted in `getOccupancy` against `MAX_ON_PLANK`, preserving `MIN_SPACING` and strict no-passing, reserving return spots on the home side, and holding crossings/waves until gatherers return), and poses (`'posing'` state with `figure.pose`/`figure.poseTime` for idle side members, plus `figure.pose` on `'on-plank'` and staying `'hanging-out'` figures). Crossing logic was left unchanged and `update()` remains pure of rendering. |
| [crowd.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/crowd.test.js) | Added 7 tests covering `Config.CROWD` tunables and weights, side hangouts (nearer/further), plank-middle gathering (`MIN_SPACING`, strict no-passing, `MAX_ON_PLANK`, returning home), holding crossings/waves during plank gathering, `'posing'` state across all configured poses, `'on-plank'` pose lifecycle, and a 600 s seeded default-config run. |
| [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md) | Updated project status, crowd state summary, and next steps. |

### Test results
All 6 test suites pass (**131 / 131**):
- `node tests/crowd.test.js`: 50 pass
- `node tests/physics.test.js`: 39 pass (including classic-script / `file://` checks)
- `node tests/renderer.test.js`: 7 pass
- `node tests/main.test.js`: 7 pass
- `node tests/sound.test.js`: 6 pass
- `node tests/sound_mapping.test.js`: 22 pass

### Left open
- [renderer.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/renderer.js) has not been updated yet to draw `figure.pose` or treat `'hanging-out'`/`'posing'` as grounded side states (`GROUNDED_STATES`) and swing limbs while `'hanging-out'` walks.
- `Crowd.populateSides` is still not wired into [main.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/main.js).
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. From Milestone 2, commute waves, crowd physics, silhouette drawing, plank-side crowd (crossing, occupancy limit, jumping, hangout, poses) and tests are done in code; overachiever, object interaction and cleanup crew are left. Side members don't appear in the game yet (`populateSides` is not called), and `renderer.js` does not yet draw poses or treat `hanging-out`/`posing` as grounded. Design choices are in `decisions.md`. All 6 test suites (131 tests) pass.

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
- Plank occupancy & jumping (plan 181 steps 6-7): a crosser may stop once (`PLANK_STOP_CHANCE`, `on-plank` for `PLANK_STAY_*` seconds), then walks on or jumps (`JUMP_CHANCE`, ballistic arc to `PHYSICS.GROUND_Y` via `Physics.createJumpArc`). At most `MAX_ON_PLANK` (4)
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` jumps off there or turns back (see "Staying on the plank"), `standing` holds still. `Crowd.update` and the crowd mass read…
- Plan 181: plank-side crowd, occupancy and jumping: **Side model:** `side` (`left`/`right`/`plank`) and `offBeam` follow x; the plank edges count as plank. Side members cycle through `idle`, `crossing`, `on-plank` (a stop on the way) and…
- Staying on the plank (run 194): **No removal:** `Crowd.update` never removes a figure. Only a soft reset does, and only for those on the plank.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).

## Files named in the task
### `js/config.js`
```
(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};

  var DEG_TO_RAD = Math.PI / 180;
  var RAD_TO_DEG = 180 / Math.PI;

  var PALETTE = {
    terracotta: '#C87A5A',
    oatmeal: '#E6DEC8',
    sage: '#8E9B82',
    charcoal: '#2B2825',
    amber: '#F4C97A',

    // Supporting warm tones derived from the five core palette swatches
    ink: '#1E1B18',
    walnutMid: '#3D322B',
    walnutGrain: '#594638',
    slate: '#474A48',
    creamLight: '#F3EDE0',
    shadow: 'rgba(43, 40, 37, 0.24)',
    amberGlow: 'rgba(244, 201, 122, 0.55)',
    mist: 'rgba(230, 222, 200, 0.85)'
  };

  var ASSETS = {
    backdrop: 'assets/generated/backdrop.png',
    woodGrain: 'assets/generated/wood_grain.png'
  };

  var LOOP = {
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.1,
    MAX_SUBSTEPS: 6
  };

  var CANVAS = {
    MAX_DPR: 2,
    MIN_WIDTH: 240,
    MIN_HEIGHT: 320
  };

  var GOLDEN_MEAN_DEG = 4.5;
  var TIPPING_POINT_DEG = 18.0;
  var MAX_TILT_DEG = 22.0;
  var CROWD_MASS = 1.0;
  // The two ends of the plank in normalized beam units
  var PLANK_LEFT_X = -1.0;
  var PLANK_RIGHT_X = 1.0;

  var PHYSICS = {
    BEAM_MIN_X: PLANK_LEFT_X,
    BEAM_MAX_X: PLANK_RIGHT_X,
    DROP_MIN_X: -0.92,
    DROP_MAX_X: 0.92,

    GOLDEN_MEAN_DEG: GOLDEN_MEAN_DEG,
    TIPPING_POINT_DEG: TIPPING_POINT_DEG,
    MAX_TILT_DEG: MAX_TILT_DEG,
    GOLDEN_MEAN_RAD: GOLDEN_MEAN_DEG * DEG_TO_RAD,
    TIPPING_POINT_RAD: TIPPING_POINT_DEG * DEG_TO_RAD,
    MAX_TILT_RAD: MAX_TILT_DEG * DEG_TO_RAD,

    // Heavy oiled-wood seesaw constants (tau_net = sum(m*x) - k*theta - c*omega)
    // Damping ratio zeta = c / (2 * sqrt(k * I)) ~= 0.89 for smooth, non-bouncy feel
    INERTIA: 10.5,
    SPRING_K: 4.8,
    DAMPING_C: 12.6,
    MAX_ANGULAR_VEL: 2.2,

    // Drop and soft-reset timing
    DROP_START_Y: 0.78,
    DROP_GRAVITY: 2.6,
    // Height of the ground beside the plank (+y = up, 0 = fulcrum). Keep it below
    // the lower plank end at TIPPING_POINT_DEG
    GROUND_Y: -0.32,
    SETTLE_DURATION: 0.22,
    SOFT_RESET_DURATION: 1.5,
    SLIDE_GRAVITY: 2.8,
    SLIDE_INITIAL_SPEED: 0.22,
    SLIDE_FADE_DURATION: 0.45,
    OBJECT_LIFESPAN: 25.0,
    CROWD_MASS: CROWD_MASS
  };

  // Crowd silhouettes: positions in normalized beam units, speeds in units per second
  var CROWD = {
    // Commute waves: interval and size are picked at random per wave
    WAVE_INTERVAL_MIN_SEC: 12.0,
    WAVE_INTERVAL_MAX_SEC: 18.0,
    WAVE_SIZE_MIN: 4,
    WAVE_SIZE_MAX: 7,
    // Gap between one figure and the next within a wave, random per figure
    WAVE_STAGGER_MIN_SEC: 0.2,
    WAVE_STAGGER_MAX_SEC: 0.5,

    CASUAL_WALK_SPEED: 0.09,
    BRISK_WALK_SPEED: 0.18, // Reserved for later milestones
    SPEED_JITTER: 0.15, // Each figure's pace varies by up to this fraction

    SILHOUETTE_MASS: CROWD_MASS,
    SPAWN_X: 0.0, // Beam centre
    DESPAWN_MARGIN: 0.08, // Commuter fade distance in the renderer; nobody is removed

    // Sides: x < PLANK_LEFT_X is left of the plank, x > PLANK_RIGHT_X is right
    // of it, and anything between (edges included) is on the plank
    PLANK_LEFT_X: PLANK_LEFT_X,
    PLANK_RIGHT_X: PLANK_RIGHT_X,
    SIZE_PER_SIDE: 4, // Members Crowd.populateSides places on each side

    // Crossing from one side to the other, at CASUAL_WALK_SPEED
    // About one figure's width. Each side has 2 * SIZE_PER_SIDE spots this far
    // apart, so either side can hold everyone
    MIN_SPACING: 0.04,
    // How long a settled member waits before it is ready to cross, random per wait
    CROSS_WAIT_MIN_SEC: 8.0,
    CROSS_WAIT_MAX_SEC: 30.0,

    // Most side members on the plank at once (at least 1). One counts from the
    // moment it sets off until it steps off the far edge. Commuters don't count
    MAX_ON_PLANK: 4,
    // Chance that a crosser stops once on the way, and how long it then stands
    PLANK_STOP_CHANCE: 0.5,
    PLANK_STAY_MIN_SEC: 2.0,
    PLANK_STAY_MAX_SEC: 6.0,

    // Chance (0 to 1) of jumping off rather than staying on: for a commuter at a
    // plank end, and for a crosser when its stop on the plank ends
    JUMP_CHANCE: 0.3,
    JUMP_UP_SPEED: 0.7, // Take-off speed upward; gravity is PHYSICS.DROP_GRAVITY

    // Hangout: idle side members may stroll to another spot on their side or
    // gather near the plank middle, stay a while, then settle back to idle
    HANGOUT_WAIT_MIN_SEC: 4.0,
    HANGOUT_WAIT_MAX_SEC: 12.0,
    HANGOUT_CHANCE: 0.4, // Chance an idle member starts a hangout when its wait ends
    HANGOUT_MIDDLE_CHANCE: 0.35, // Share of hangouts that gather at the plank middle
    HANGOUT_MIDDLE_RANGE: 0.24, // Half-width around the plank centre for gathering
    HANGOUT_STAY_MIN_SEC: 2.0,
    HANGOUT_STAY_MAX_SEC: 6.0,

    // Poses: idle side members (and figures pausing on the plank or staying in
    // a hangout) may hold a pose from POSES for a random duration
    POSES: ['arms-up', 'leaning', 'hands-on-hips', 'sitting', 'arms-folded'],
    POSE_WAIT_MIN_SEC: 4.0,
    POSE_WAIT_MAX_SEC: 12.0,
    POSE_CHANCE: 0.45, // Chance of posing when the pose wait ends or on a stop
    POSE_DURATION_MIN_SEC: 1.5,
    POSE_DURATION_MAX_SEC: 4.5
  };

  var WEIGHT_TIERS = {
    light: {
      id: 'light',
      index: 0,
      key: '1',
      label: 'Light',
      itemName: 'Paperclip & Sticky Note',
      mass: 1.5,
      radiusNorm: 0.042
    },
    medium: {
      id: 'medium',
      index: 1,
      key: '2',
      label: 'Medium',
      itemName: 'Ceramic Coffee Mug',
      mass: 3.5,
      radiusNorm: 0.062
    },
    heavy: {
      id: 'heavy',
      index: 2,
      key: '3',
      label: 'Heavy',
      itemName: 'Thick Hardcover Manual',
      mass: 6.5,
      radiusNorm: 0.088
    }
  };

  var WEIGHT_TIER_ORDER = ['light', 'medium', 'heavy'];

  var ZONES = {
    GOLDEN_MEAN: 'golden_mean',
    SLACKERS: 'slackers',
    OVERACHIEVERS: 'overachievers',
    TIPPING: 'tipping'
  };

  var LAYOUT = {
    landscape: {
      beamWidthRatio: 0.80,
      beamMaxHeightRatio: 1.18,
      beamMaxPx: 920,
      beamThicknessRatio: 0.032,
      minBeamThickness: 18,
      fulcrumYRatio: 0.60,
      fulcrumWidthRatio: 0.13,
      fulcrumHeightRatio: 0.145,
      dropZoneYRatio: 0.17,
      levelBarYRatio: 0.31,
      dockYRatio: 0.895,
      referenceBeamPx: 800
    },
    portrait: {
      beamWidthRatio: 0.88,
      beamMaxHeightRatio: 0.62,
      beamMaxPx: 680,
      beamThicknessRatio: 0.042,
      minBeamThickness: 16,
      fulcrumYRatio: 0.58,
      fulcrumWidthRatio: 0.16,
      fulcrumHeightRatio: 0.18,
      dropZoneYRatio: 0.21,
      levelBarYRatio: 0.35,
      dockYRatio: 0.88,
      referenceBeamPx: 600
    }
  };

  var INPUT = {
    DROP_DEBOUNCE_SEC: 0.24,
    WHEEL_THRESHOLD: 24,
    WHEEL_COOLDOWN_SEC: 0.12,
    WHEEL_RESET_SEC: 0.22,
    PREVIEW_FADE_IN_SPEED: 14.0,
    PREVIEW_FADE_OUT_SPEED: 11.0,
    TIER_FLASH_DURATION: 0.22,
    TOUCH_MOUSE_GUARD_MS: 500,
    MAX_DROP_START_Y: 1.25
  };

  var AUDIO = {
    MUTED: false // true starts the game silent; the HUD button toggles it
  };

  Mediocrity.Config = {
    VERSION: '0.1.0',
    AUDIO: AUDIO,
    DEG_TO_RAD: DEG_TO_RAD,
    RAD_TO_DEG: RAD_TO_DEG,
    PALETTE: PALETTE,
    ASSETS: ASSETS,
    LOOP: LOOP,
    CANVAS: CANVAS,
    PHYSICS: PHYSICS,
    CROWD: CROWD,
    WEIGHT_TIERS: WEIGHT_TIERS,
    WEIGHT_TIER_ORDER: WEIGHT_TIER_ORDER,
    ZONES: ZONES,
    LAYOUT: LAYOUT,
    INPUT: INPUT
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

- `js/renderer.js` (code, 68877 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
