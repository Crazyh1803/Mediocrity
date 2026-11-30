# Task: Commute wave spawner

In js/crowd.js, add a commute-wave timer that spawns 4-7 silhouettes at the beam centre every 12-18 s, all walking toward one randomly chosen end at a steady casual pace. Stagger spawns by a few tenths of a second per figure and jitter per-figure speed so the group reads as an organic wave, not a line. Silhouettes leaving the beam are removed.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 172: Plan 171, step 1: Crowd config constants (claude_code, sonnet; done)
Asked: In js/config.js, add a crowd config block: commute wave interval 12-18 s (random per wave), wave size 4-7, casual walk speed, brisk speed (for later milestones), silhouette mass 1.0, spawn x = 0 (beam centre), and a despawn margin past the beam ends. Follow the existing config style. Do not change other constants.
Files changed: `STATE.md`, `js/config.js`
Agent's report:
```
I added the crowd config block to `js/config.js` as `CROWD`, exported as `Mediocrity.Config.CROWD`. I haven't run any code: the command to load the config and run the physics tests needed approval and was blocked.

| Constant | Value |
|---|---|
| `WAVE_INTERVAL_MIN_SEC` / `WAVE_INTERVAL_MAX_SEC` | 12 / 18 |
| `WAVE_SIZE_MIN` / `WAVE_SIZE_MAX` | 4 / 7 |
| `CASUAL_WALK_SPEED` | 0.09 |
| `BRISK_WALK_SPEED` (for later milestones) | 0.18 |
| `SILHOUETTE_MASS` | 1.0 |
| `SPAWN_X` (beam centre) | 0.0 |
| `DESPAWN_MARGIN` (past either beam end) | 0.08 |

- **My choices:** you didn't give numbers for the two speeds or the despawn margin, so tune them as you like. Speeds are in beam units per second, where the beam runs from -1 to 1. At casual speed, a figure takes about 11 s to walk from the centre to an end.
- **Shared mass:** `PHYSICS.CROWD_MASS` already existed, so it and `CROWD.SILHOUETTE_MASS` now both come from one `CROWD_MASS` variable. Its value is still 1.0, and no other constant values changed.
- **Random intervals:** the config only holds the minimum and maximum. The wave spawner will need to pick a value for each wave.

I also added one line to `STATE.md` noting that nothing reads these constants yet.

**Still open:** run `node tests/physics.test.js` to check the change.
```

### Run 173: Plan 171, step 2: Silhouette entity and state machine (claude_code, sonnet; done)
Asked: Create js/crowd.js with a Silhouette entity (x, direction, speed, mass from config, state: walking, standing, leaving, plus a per-figure random speed jitter) and an update(dt) that moves walking figures along the beam and reverses or despawns at the ends. Use an injectable RNG so tests can seed it. Export a small API for spawn, update, and reading total mass and centre-of-mass position. Do not wire it into main.js yet.
Files changed: `STATE.md`, `index.html`, `js/config.js`, `js/crowd.js`, `tests/crowd.test.js`
Agent's report:
```
I created `js/crowd.js` with the silhouette entity and its state machine, but **I haven't run any tests or code**. `node` needed approval in both Git Bash and PowerShell.

**API (`Mediocrity.Crowd`)**

| Call | What it does |
|---|---|
| `createCrowd({ rng })` | Creates an empty crowd; `rng` defaults to `Math.random` |
| `spawn(crowd, { x, direction, speed, state })` | Adds a figure; all options are optional |
| `update(crowd, dt)` | Moves walking and leaving figures |
| `getTotalMass(crowd)` | Total mass on the beam |
| `getCenterOfMass(crowd)` | Beam x position of the centre of mass, or 0 if nothing is on the beam |

**Behaviour I chose** (the task didn't specify these):
- **Beam ends:** `walking` figures turn around. `leaving` figures keep moving and are removed once past the despawn margin. `standing` figures don't move.
- **Off the beam:** figures past either end carry no weight, matching how the physics code treats them.
- **Soft reset:** `update` ignores figures that `physics.js` has set to `sliding`.
- **Defaults:** figures spawn at the beam centre, walking at casual speed, in a random direction.
- **Speed:** actual pace is `speed * speedJitter`, so you can change the base speed later and each figure keeps its variation.

**Other files changed**
- `js/config.js`: added `CROWD.SPEED_JITTER: 0.15` (±15%), a starting value you can tune.
- `index.html`: added the `crowd.js` script tag, because an existing test requires every file in `js/` to be loaded. `main.js` is unchanged.
- `tests/crowd.test.js`: new tests with a seeded RNG.
- `STATE.md`: updated.

**Still open**
- Run `node tests/crowd.test.js` and `node tests/physics.test.js`.
- No independent code review was run.
- The wiring step still needs to call `update` and connect `crowd.figures` to the physics world's `crowd` list, so the figures affect the beam and get drawn.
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
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends, `leaving` despawns past the margin. Loaded by `index.html` but not wired into `main.js`. Tests: `node tests/crowd.test.js`.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button stub (`state.muted`, `HUD.onMuteChange`, optional `Mediocrity.Audio.setMuted`).

- `tests/physics.test.js` (`node tests/physics.test.js`, no dependencies): torque, damping, mass tiers, zones, soft reset, playtime clock, and classic-script/`file://` checks on `index.html` and `js/*.js`.
- `goldenMeanStreak` now resets on leaving the Golden Mean and in `resetWorld` (it never reset before).

### Broken or unfinished
- Playtime is not saved between sessions; Vibe Pack drawer and audio are later milestones (tapping the clock currently drops an item).

### Next
- Run `node tests/physics.test.js` and `node tests/crowd.test.js`; fix any failures.
- Open `index.html` and check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

### Watch out for
- The level bubble moves toward the heavy (low) side so it matches the zone names, unlike a real spirit level.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

### Recent runs
- #173 Plan 171, step 2: Silhouette entity and state machine: claude_code, done; index.html, js/config.js, js/crowd.js +1 more
- #172 Plan 171, step 1: Crowd config constants: claude_code, done; js/config.js
- #171 Plan: Integrate the 1. The Living Crowd: Tiny silhouetted figures: claude_code, done
- #170 Plan 159, step 10: Independent review: codex, done
- #169 Plan 159, step 9: Physics unit tests and file:// checks (milestone 1): claude_code, done; js/physics.js, tests/physics.test.js
- #168 Pl
[...rest of STATE.md cut...]

## Recent decisions
None recorded yet.

## Files named in the task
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

  // options.rng: function returning a number in [0, 1); defaults to Math.random
  function createCrowd(options) {
    var opts = options || {};
    return {
      rng: typeof opts.rng === 'function' ? opts.rng : Math.random,
      nextId: 1,
      figures: [] // Mutated in place, so the array can be shared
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
      : (crowd.rng() < 0.5 ? -1 : 1);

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

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
