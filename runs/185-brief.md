# Task: Plank sides and crowd side model

Read js/crowd.js, js/physics.js, js/config.js and js/renderer.js. Give each crowd member a side (left of plank, right of plank, or on plank) and a state (idle, walking, crossing, on-plank, jumping). Put the plank's left and right edge positions and the crowd size per side in js/config.js. Keep the existing crowd behaviour working. Do not add new dependencies.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 183: Plan 181, step 2: Item impact sounds on drop (claude_code, sonnet; done)
Asked: Read notes/impact_sounds.md and js/data.js, js/physics.js, js/main.js. Map every droppable item in data.js to one material from the notes. Add js/sound.js: a WebAudio synth (no audio files, no new dependencies) that plays a short impact on a wooden plank for each material, using the pitch, decay and character from the notes (noise burst plus a damped sine for wood, ringing for glass and metal, dull thud for cloth). Trigger it when an item lands on the plank, from the existing landing event. Start the AudioContext only after a user gesture. Add a mute flag in js/config.js. Keep the diff minimal.
Files changed: `STATE.md`, `index.html`, `js/config.js`, `js/data.js`, `js/main.js`, `js/sound.js`, `tests/sound.test.js`
Agent's report:
```
Items now play a synthesized impact sound when they land on the plank. I couldn't run the tests because `node` needed approval, so neither the tests nor the sound has been verified.

**Material mapping** (`js/data.js`):

| Item | Material | Why |
|---|---|---|
| Paperclip & Sticky Note | metal | My call: the paperclip is what would click on the wood |
| Ceramic Coffee Mug | ceramic | |
| Thick Hardcover Manual | paper | `cloth` would also fit a cloth-bound cover, for a duller thud |

**Changes**
- **`js/sound.js` (new):** a WebAudio synth with a voice for all 11 materials, using the decay times from the notes. I chose the frequencies to match each low, mid or high pitch and the described character. Wood is damped sines plus a noise burst, metal, glass and ceramic ring, and cloth is a muffled thud. Every material except wood also gets a short plank knock.
- **User gesture:** the AudioContext is created only on the first click, tap or key press.
- **`js/main.js`:** one sound per existing `land` event. The starting mute state now comes from the config.
- **`js/config.js`:** added `AUDIO.MUTED`, set to `false`.
- **Mute button:** `sound.js` is exposed as `Mediocrity.Audio`, which the HUD already calls, so the existing button should now mute the sound.
- **Also changed:** `index.html` loads the new script, `tests/sound.test.js` is new, and `STATE.md` is updated.

**Left open**
- **Tests:** run `node --test tests/sound.test.js tests/main.test.js tests/physics.test.js tests/crowd.test.js`.
- **Listening check:** open `index.html`, drop each of the three items and try the mute button. Expect to tune the levels and frequencies by ear.
- **Notes look odd in places:** wood lasts 1000 ms while ringing metal lasts only 200 ms. I followed them as written; to change a decay, edit both the notes and `sound.js`, since the test compares them.
- **Silent case:** an item still falling when a soft reset starts has no `land` event, so it makes no sound.
- **Review:** no independent review was run.
```

### Run 184: Plan 181, step 3: Sound mapping tests (claude_code, sonnet; done)
Asked: Write tests for the item-to-material mapping and the per-material sound parameter lookup in js/sound.js, separate from the AudioContext. Cover every droppable item in data.js, unknown items falling back to a default, and the mute flag. Use the project's existing test setup. Do not change the game logic.
Files changed: `STATE.md`, `tests/sound.test.js`, `tests/sound_mapping.test.js`
Agent's report:
```
I wrote the sound tests, but **none of them have been run**: `node` needed approval, so I only checked them against the source by reading it.

**There is no default fallback.** You asked for unknown items to fall back to a default, but the game has no default material. I didn't add one, since that would change game logic. The tests check what happens now:
- `playImpact` with an unknown material returns `false` and creates no sound.
- Dropping an unknown item returns `null`, so it never lands.

**Changes**
- **`tests/sound_mapping.test.js` (new):** uses `node:test`, like the existing tests.

| Area | What's checked | Uses a fake AudioContext? |
|---|---|---|
| Item mapping | The droppable items are exactly paperclip → metal, mug → ceramic and manual → paper, and each material exists | No |
| Sound parameters | All 11 materials match the notes' names, decay and pitch band, with valid tone and noise values | No |
| Unknown item | The drop is rejected | No |
| Unknown material | Nothing plays | Yes |
| Mute | Off by default; starting muted, muting during play, muting before the first click and unmuting | Yes, except the default check |

- **`tests/sound.test.js`:** added one test that drops each item and checks that its landing plays the mapped material.
- **`STATE.md`:** lists the new test file and notes that there is no default material.

**Left open**
- **Run the tests:** `node --test tests/sound.test.js tests/sound_mapping.test.js`
- **Default material:** if you want one, say which. It's a small change to `js/sound.js`, plus an update to the unknown-material test.
- **Edge case:** from reading the code, `playImpact('toString')` or another built-in object property name would throw while audio is running, instead of returning `false`. The current items can't trigger this, and I didn't test or fix it.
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
- Crowd weight in physics: `Physics.step(world, dt, crowd)` and `computeTorque(world, crowd)` take an optional `Mediocrity.Crowd` crowd (total mass at its centre of mass); `computeTorque` also returns `totalMass` and `centerOfGravity`. The caller runs `Crowd.update`.
- Crowd in the game loop (`js/main.js`): created on start, updated each fixed step (held while paused or soft-resetting), passed to `Physics.step`. `world.crowd` shares `crowd.figures`, so figures draw, slide off on soft reset and weigh once. Fresh crowd after a soft reset or `app.restart()` (no UI calls it). Tests: `node tests/main.test.js`.
- Crowd drawing (`drawCrowd` in `js/renderer.js`): small ink figures (head, body, arms, legs), height `beamLength * 0.04` (min 18 px). `walking`/`leaving` swing legs and arms by distance walked and fade out past a beam end; `standing`/`sliding` hold a still pose. Not yet seen in a browser.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests: `node tests/sound.test.js` (game wiring) and `node tests/sound_mapping.test.js` (item mapping, parameters, unknown input,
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

### `js/crowd.js`
```
(function (root) {
  'use strict';

  // Crowd silhouettes. Requires config.js to be loaded first.
  //
  // End-of-beam rule depends on state:
  //   walking  - turns around at either beam end
  //   leaving  - walks past the end, removed once beyond DESPAWN_MARGIN
  //   standing - does not move
  // Figures in any other state (physics.js sets 'sliding' during a soft reset)
  // are left alone and not counted in the mass readouts.
  //
  // Commute waves: update() runs a timer that sends a small group of 'leaving'
  // figures from the beam centre toward one end, entering one after another.

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;

  var STATES = {
    WALKING: 'walking',
    STANDING: 'standing',
    LEAVING: 'leaving'
  };

  function isFiniteNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function isOffBeam(x) {
    return x < Config.PHYSICS.BEAM_MIN_X || x > Config.PHYSICS.BEAM_MAX_X;
  }

  function randomBetween(rng, min, max) {
    return min + rng() * (max - min);
  }

  function randomDirection(rng) {
    return rng() < 0.5 ? -1 : 1;
  }

  function nextWaveInterval(rng) {
    return randomBetween(rng, Config.CROWD.WAVE_INTERVAL_MIN_SEC, Config.CROWD.WAVE_INTERVAL_MAX_SEC);
  }

  // options.rng: function returning a number in [0, 1); defaults to Math.random
  function createCrowd(options) {
    var opts = options || {};
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    return {
      rng: rng,
      nextId: 1,
      figures: [], // Mutated in place, so the array can be shared
      timeToNextWave: nextWaveInterval(rng),
      pending: [] // Wave members not yet on the beam: { delay, direction }
    };
  }

  // options (all optional): x, direction (-1 | 1), speed, state
  // A figure's actual pace is speed * speedJitter.
  function spawn(crowd, options) {
    var opts = options || {};
    var settings = Config.CROWD;
    var margin = settings.DESPAWN_MARGIN;

    var x = isFiniteNumber(opts.x) ? opts.x : settings.SPAWN_X;
    x = Math.min(Math.max(x, Config.PHYSICS.BEAM_MIN_X - margin), Config.PHYSICS.BEAM_MAX_X + margin);

    var direction = opts.direction
      ? (opts.direction > 0 ? 1 : -1)
      : randomDirection(crowd.rng);

    var figure = {
      id: crowd.nextId++,
      x: x,
      direction: direction,
      speed: isFiniteNumber(opts.speed) ? opts.speed : settings.CASUAL_WALK_SPEED,
      speedJitter: 1 + (crowd.rng() * 2 - 1) * settings.SPEED_JITTER,
      mass: settings.SILHOUETTE_MASS,
      state: opts.state || STATES.WALKING,
      offBeam: isOffBeam(x)
    };

    crowd.figures.push(figure);
    return figure;
  }

  // Queue one wave: a shared direction, each member a little behind the last
  function queueWave(crowd) {
    var settings = Config.CROWD;
    var sizes = settings.WAVE_SIZE_MAX - settings.WAVE_SIZE_MIN + 1;
    var size = settings.WAVE_SIZE_MIN + Math.floor(crowd.rng() * sizes);
    var direction = randomDirection(crowd.rng);
    var delay = 0;

    for (var i = 0; i < size; i++) {
      crowd.pending.push({ delay: delay, direction: direction });
      delay += randomBetween(crowd.rng, settings.WAVE_STAGGER_MIN_SEC, settings.WAVE_STAGGER_MAX_SEC);
    }
  }

  // Run the wave timer and put any members now due at the beam centre
  function updateWaves(crowd, dt) {
    var pending = crowd.pending;
    var i;

    for (i = 0; i < pending.length; i++) {
      pending[i].delay -= dt;
    }

    // At most one new wave per step, so a long dt cannot pile waves up
    crowd.timeToNextWave -= dt;
    if (crowd.timeToNextWave <= 0) {
      queueWave(crowd);
      crowd.timeToNextWave = nextWaveInterval(crowd.rng);
    }

    for (i = 0; i < pending.length; i++) {
      if (pending[i].delay <= 0) {
        spawn(crowd, { direction: pending[i].direction, state: STATES.LEAVING });
        pending.splice(i, 1);
        i--;
      }
    }
  }

  function update(crowd, dt) {
    if (!isFiniteNumber(dt) || dt <= 0) {
      return crowd;
    }

    var minX = Config.PHYSICS.BEAM_MIN_X;
    var maxX = Config.PHYSICS.BEAM_MAX_X;
    var margin = Config.CROWD.DESPAWN_MARGIN;
    var figures = crowd.figures;

    // Backwards so removal does not skip figures
    for (var i = figures.length - 1; i >= 0; i--) {
      var figure = figures[i];
      var leaving = figure.state === STATES.LEAVING;
      if (!leaving && figure.state !== STATES.WALKING) {
        continue;
      }

      figure.x += figure.direction * figure.speed * figure.speedJitter * dt;

      if (leaving) {
        if (figure.x < minX - margin || figure.x > maxX + margin) {
          figures.splice(i, 1);
          continue;
        }
      } else {
        // Reflect the overshoot. Checking direction lets a figure that starts
        // past an end walk onto the beam.
        while ((figure.direction > 0 && figure.x > maxX) || (figure.direction < 0 && figure.x < minX)) {
          figure.x = 2 * (figure.direction > 0 ? maxX : minX) - figure.x;
          figure.direction = -figure.direction;
        }
      }

      figure.offBeam = isOffBeam(figure.x);
    }

    // After movement, so new arrivals start at the centre
    updateWaves(crowd, dt);

    return crowd;
  }

  // Only figures that are on the beam and in a crowd state carry weight
  function isOnBeam(figure) {
    return !figure.offBeam &&
      (figure.state === STATES.WALKING || figure.state === STATES.STANDING || figure.state === STATES.LEAVING);
  }

  function getTotalMass(crowd) {
    var total = 0;
    for (var i = 0; i < crowd.figures.length; i++) {
      if (isOnBeam(crowd.figures[i])) {
        total += crowd.figures[i].mass;
      }
    }
    return total;
  }

  // Beam x of the centre of mass; 0 (the fulcrum) when no mass is on the beam
  function getCenterOfMass(crowd) {
    var total = 0;
    var moment = 0;
    for (var i = 0; i < crowd.figures.length; i++) {
      var figure = crowd.figures[i];
      if (isOnBeam(figure)) {
        total += figure.mass;
        moment += figure.mass * figure.x;
      }
    }
    return total > 0 ? moment / total : 0;
  }

  Mediocrity.Crowd = {
    STATES: STATES,
    createCrowd: createCrowd,
    spawn: spawn,
    update: update,
    getTotalMass: getTotalMass,
    getCenterOfMass: getCenterOfMass
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

- `js/physics.js` (code, 28600 bytes, tags: js)

- `js/renderer.js` (code, 65165 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
