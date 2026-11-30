# Task: Item impact sounds on drop

Read notes/impact_sounds.md and js/data.js, js/physics.js, js/main.js. Map every droppable item in data.js to one material from the notes. Add js/sound.js: a WebAudio synth (no audio files, no new dependencies) that plays a short impact on a wooden plank for each material, using the pitch, decay and character from the notes (noise burst plus a damped sine for wood, ringing for glass and metal, dull thud for cloth). Trigger it when an item lands on the plank, from the existing landing event. Start the AudioContext only after a user gesture. Add a mute flag in js/config.js. Keep the diff minimal.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 182: Plan 181, step 1: Impact sound notes per material (ollama, qwen2.5-coder:14b-16k; done)
Asked: Write one line per material, in this order: wood, metal, glass, ceramic, stone, cloth, paper, plastic, rubber, fruit, soft (a bag of stuff). Each line has the form 'material: sound character | pitch (low, mid or high) | decay in ms | how it sounds when it hits a piece of wood'. Use 12 words or fewer for the last field. Output only the 11 lines, no headings and no other text.
Files changed: `notes/impact_sounds.md`
Agent's report:
```
wood: *thud* | low | 1000ms | Warm, dull impact.
metal: *clank* | high | 200ms | Clear, resonant sound.
glass: *clink* | high | 300ms | Sharp, brittle sound.
ceramic: *ding* | mid | 400ms | Smooth, crisp impact.
stone: *boom* | low | 500ms | Heavy, deep sound.
cloth: *rustle* | low | 150ms | Soft, swishing sound.
paper: *crinkle* | mid | 300ms | Thin, crisp impact.
plastic: *snap* | high | 250ms | Sharp, brittle sound.
rubber: *bounce* | mid | 600ms | Bouncy, squishy sound.
fruit: *squish* | mid | 400ms | Juicy, soft impact.
soft (bag of stuff): *mush* | low | 700ms | Spongy, compressible sound.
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

  var PHYSICS = {
    BEAM_MIN_X: -1.0,
    BEAM_MAX_X: 1.0,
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
    DESPAWN_MARGIN: 0.08 // Distance past either beam end before removal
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

  Mediocrity.Config = {
    VERSION: '0.1.0',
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

### `js/data.js`
```
(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};

  // Player-facing copy and starter data, kept as plain JS so file:// needs no fetch().
  // Copy source: notes/ui_copy.md. Pack table: GDD section 6.
  // Physics tuning (mass, radius, thresholds) stays in js/config.js.
  Mediocrity.Data = {
    starterPackId: 'everyday_desk',

    tiers: {
      light: {
        label: 'Light',
        itemName: 'Paperclip & Sticky Note',
        tagline: 'Tiny but mighty.'
      },
      medium: {
        label: 'Medium',
        itemName: 'Ceramic Coffee Mug',
        tagline: 'Balanced and cozy.'
      },
      heavy: {
        label: 'Heavy',
        itemName: 'Thick Hardcover Manual',
        tagline: 'Dense and reassuring.'
      }
    },

    // Keyed by the zone ids in Config.ZONES
    zones: {
      slackers: {
        position: 'Left Drift',
        label: 'The Slackers',
        description: 'Casually off-center.',
        whisper: 'Feeling a bit light.'
      },
      golden_mean: {
        position: 'Center Balance',
        label: 'The Golden Mean',
        description: 'Perfect equilibrium.',
        whisper: "Everything's just right."
      },
      overachievers: {
        position: 'Right Drift',
        label: 'The Overachievers',
        description: 'Tightly weighted.',
        whisper: 'Slightly top-heavy, but okay.'
      }
    },

    // Ordered by unlock requirement (seconds of Golden Mean playtime)
    vibePacks: [
      { id: 'everyday_desk', name: 'Everyday Desk', unlockSeconds: 0 },
      { id: 'analog_lounge', name: 'Analog Lounge', unlockSeconds: 30 * 60 },
      { id: 'zen_garden', name: 'Zen Garden', unlockSeconds: 90 * 60 },
      { id: 'sunday_morning', name: 'Sunday Morning', unlockSeconds: 180 * 60 }
    ],

    hud: {
      playedLabel: 'PLAYED',
      dockLabel: 'Weight selection',
      muteLabel: 'Mute audio'
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

- `js/main.js` (code, 24512 bytes, tags: js)

- `js/physics.js` (code, 28600 bytes, tags: js)

### `notes/impact_sounds.md`
```
wood: *thud* | low | 1000ms | Warm, dull impact.
metal: *clank* | high | 200ms | Clear, resonant sound.
glass: *clink* | high | 300ms | Sharp, brittle sound.
ceramic: *ding* | mid | 400ms | Smooth, crisp impact.
stone: *boom* | low | 500ms | Heavy, deep sound.
cloth: *rustle* | low | 150ms | Soft, swishing sound.
paper: *crinkle* | mid | 300ms | Thin, crisp impact.
plastic: *snap* | high | 250ms | Sharp, brittle sound.
rubber: *bounce* | mid | 600ms | Bouncy, squishy sound.
fruit: *squish* | mid | 400ms | Juicy, soft impact.
soft (bag of stuff): *mush* | low | 700ms | Spongy, compressible sound.
```

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
