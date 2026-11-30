# Task: Crossing the plank between sides

In js/crowd.js, members on one side walk onto the plank and across it to the other side at random intervals, then settle and wait again. Use the side model and states from the previous step. Walking speed comes from config.js. Members must never overlap one another on the way.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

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

### Run 185: Plan 181, step 4: Plank sides and crowd side model (claude_code, sonnet; done)
Asked: Read js/crowd.js, js/physics.js, js/config.js and js/renderer.js. Give each crowd member a side (left of plank, right of plank, or on plank) and a state (idle, walking, crossing, on-plank, jumping). Put the plank's left and right edge positions and the crowd size per side in js/config.js. Keep the existing crowd behaviour working. Do not add new dependencies.
Files changed: `STATE.md`, `js/config.js`, `js/crowd.js`, `js/physics.js`, `tests/crowd.test.js`
Agent's report:
```
Each crowd member now has a side and one of the new states, but the game doesn't place anyone on the left or right sides yet. **I couldn't run the tests** because `node` needed approval, so I only checked the changes by reading the code.

**What changed**

| File | Change |
|---|---|
| `js/config.js` | Added `CROWD.PLANK_LEFT_X` (-1.0), `CROWD.PLANK_RIGHT_X` (1.0) and `CROWD.SIZE_PER_SIDE` (4). The beam ends now use the same two edge values, so they can't drift apart. |
| `js/crowd.js` | Every member has a `side` (`left`, `right` or `plank`), updated as it moves. The plank edges count as on the plank. |
| `js/crowd.js` | Added the states `idle`, `crossing`, `on-plank` and `jumping`; `walking` already existed. |
| `js/crowd.js` | Added `getSide(x)` and `populateSides(crowd)`, which places idle members on both sides, facing the plank. |
| `js/physics.js` | A `jumping` member puts no weight on the beam. |
| `tests/crowd.test.js` | Added four tests for sides, side changes, populating and weight. |
| `STATE.md` | Recorded the model and what needs doing before it's used in the game. |

**How existing behaviour is kept**
- `standing` and `leaving` stay as they were, so commute waves and turning around at the beam ends should work as before.
- `crossing`, `on-plank` and `jumping` don't move anyone yet. Crossing and jumping are later steps in plan 181.

**Left open**
- **Tests:** run `node --test tests/crowd.test.js tests/physics.test.js tests/main.test.js tests/sound.test.js tests/sound_mapping.test.js`.
- **Side members aren't in the game:** nothing calls `populateSides` yet. Before something does, three things need handling:
  - A soft reset would slide the side members along the beam.
  - The fresh crowd created after a reset would need populating too.
  - The renderer doesn't place anyone on the ground. Step 8 covers drawing, but the plan's steps don't clearly cover the other two or the call itself, so add them to step 5.
- **Narrow side areas:** side members stand within 0.08 beam units past each edge (the existing `DESPAWN_MARGIN`), so four per side will overlap visually. Step 5 asks for no overlap while crossing, so you may want wider side areas then.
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
- Plank sides (plan 181 step 4): every figure has `side` (`left`/`right`/`plank`, from x against `Config.CROWD.PLANK_LEFT_X`/`PLANK_RIGHT_X`, which also set the beam ends). `STATES` adds `idle`, `crossing`, `on-plank`, `jumping` (no movement yet); all but `jumping` weigh when on the plank. `Crowd.populateSides` adds `SIZE_PER_SIDE` (4) idle figures per side; the game does not call it yet.
- Crowd weight in physics: `Physics.step(world, dt, crowd)` and `computeTorque(world, crowd)` take an optional `Mediocrity.Crowd` crowd (total mass at its centre of mass); `computeTorque` also returns `totalMass` and `centerOfGravity`. The caller runs `Crowd.update`.
- Crowd in the game loop (`js/main.js`): created on start, updated each fixed step (held while paused or soft-resetting), passed to `Physics.step`. `world.crowd` shares `crowd.figures`, so figures draw, slide off on soft reset and weigh once. Fresh crowd after a soft reset or `app.restart()` (no UI calls it). Tests: `node tests/main.test.js`.
- Crowd drawing (`drawCrowd` in `js/renderer.js`): small ink figures (head, body, arms, legs), height `beamLength * 0.04` (min 18 px). `walking`/`leaving` swing legs and arms by distance walked and fade out past a beam end; `standing`/`sliding` hold a still pose. Not yet seen in a browser.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` walks past it and is removed beyond `DESPAWN_MARGIN`, `standing` holds still. `Crowd.update` and the crowd mass readouts i…

## Files named in the task
### `js/crowd.js`
```
(function (root) {
  'use strict';

  // Crowd silhouettes. Requires config.js to be loaded first.
  //
  // Every figure has a side ('left' of the plank, 'right' of it, or on the
  // 'plank'), kept in step with its x. offBeam is true for left and right.
  //
  // Movement depends on state:
  //   walking  - moves, turns around at either plank end
  //   leaving  - walks past the end, removed once beyond DESPAWN_MARGIN
  //   idle, standing, crossing, on-plank, jumping - update() does not move them
  // A figure on the plank weighs on the beam unless it is jumping. Figures in
  // any unlisted state (physics.js sets 'sliding' during a soft reset) are left
  // alone and not counted in the mass readouts.
  //
  // Commute waves: update() runs a timer that sends a small group of 'leaving'
  // figures from the beam centre toward one end, entering one after another.

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;

  var STATES = {
    IDLE: 'idle',
    WALKING: 'walking',
    CROSSING: 'crossing',
    ON_PLANK: 'on-plank',
    JUMPING: 'jumping',
    STANDING: 'standing',
    LEAVING: 'leaving'
  };

  var SIDES = {
    LEFT: 'left',
    RIGHT: 'right',
    PLANK: 'plank'
  };

  // States that carry weight while on the plank
  var WEIGHTED_STATES = [
    STATES.IDLE,
    STATES.WALKING,
    STATES.CROSSING,
    STATES.ON_PLANK,
    STATES.STANDING,
    STATES.LEAVING
  ];

  function isFiniteNumber(value) {
    return typeof value === 'number' && isFinite(value);
  }

  function getSide(x) {
    if (x < Config.CROWD.PLANK_LEFT_X) {
      return SIDES.LEFT;
    }
    return x > Config.CROWD.PLANK_RIGHT_X ? SIDES.RIGHT : SIDES.PLANK;
  }

  // Move a figure's side and offBeam flag in step with its x
  function syncSide(figure) {
    figure.side = getSide(figure.x);
    figure.offBeam = figure.side !== SIDES.PLANK;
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
    x = Math.min(Math.max(x, settings.PLANK_LEFT_X - margin), settings.PLANK_RIGHT_X + margin);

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
      state: opts.state || STATES.WALKING
    };
    syncSide(figure);

    crowd.figures.push(figure);
    return figure;
  }

  // Add SIZE_PER_SIDE idle figures to each side, spread over the strip between
  // the plank edge and DESPAWN_MARGIN, facing the plank
  function populateSides(crowd) {
    var settings = Config.CROWD;
    var count = settings.SIZE_PER_SIDE;

    for (var i = 1; i <= count; i++) {
      var offset = settings.DESPAWN_MARGIN * i / count;
      spawn(crowd, { x: settings.PLANK_LEFT_X - offset, direction: 1, state: STATES.IDLE });
      spawn(crowd, { x: settings.PLANK_RIGHT_X + offset, direction: -1, state: STATES.IDLE });
    }

    return crowd;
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

    var minX = Config.CROWD.PLANK_LEFT_X;
    var maxX = Config.CROWD.PLANK_RIGHT_X;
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

      syncSide(figure);
    }

    // After movement, so new arrivals start at the centre
    updateWaves(crowd, dt);

    return crowd;
  }

  // Only figures that are on the beam and in a weighted state carry weight
  function isOnBeam(figure) {
    return !figure.offBeam && WEIGHTED_STATES.indexOf(figure.state) !== -1;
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
    SIDES: SIDES,
    createCrowd: createCrowd,
    spawn: spawn,
    populateSides: populateSides,
    getSide: getSide,
    update: update,
    getTotalMass: getTotalMass,
    getCenterOfMass: getCenterOfMass
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
