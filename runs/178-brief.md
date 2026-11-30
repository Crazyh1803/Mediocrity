# Task: Crowd and physics tests

Add tests/crowd.test.js (match the style of tests/physics.test.js) covering: wave size 4-7, interval 12-18 s with a seeded RNG, all wave members walk toward the same end, figures are removed after leaving, silhouette mass is 1.0, and the crowd shifts centre of gravity in the physics step. Run the existing test suite and make sure it passes.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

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

### Run 177: Plan 171, step 6: Draw silhouettes (claude_code, sonnet; done)
Asked: In js/renderer.js, draw each silhouette as a small dark figure (head, body, arms and legs with a simple walk-cycle leg swing) standing on the beam surface at its x. Procedural canvas shapes only; no image assets. Scale to match the existing beam drawing. Draw standing figures without the swing.
Files changed: `STATE.md`, `js/renderer.js`
Agent's report:
```
The crowd is now drawn as small dark walking figures, but **I haven't run it or seen it on screen**. Running `node` needed approval, so the code is checked only by reading it and working through the sizes.

**What changed**
- **`js/renderer.js`:** `drawCrowd` replaces the old placeholder drawing. It uses canvas shapes only.
  - **Figure:** each has a head, body, two arms and two legs, with its feet on the beam surface at its x and tilted with the beam.
  - **Walking:** `walking` and `leaving` figures swing their legs, with arms swinging opposite and a slight body bob. The swing follows distance walked, so it stops when the game is paused.
  - **Standing:** figures stand still with legs and arms slightly apart. Figures sliding off during a soft reset use the same pose.
  - **Scale:** height is 4% of the beam length (about 32 px on an 800 px beam, never under 18 px). I based this on the proportions in `Base Image.jpg`.
- **`STATE.md`:** added a line describing the crowd drawing.

**One addition you didn't ask for:** figures walking past a beam end now fade out before they're removed, so they don't appear to stand on thin air.

**Still open**
- **Browser check:** open `index.html` and wait 12–18 s for the first wave. Check figure size, the leg swing and the pose on a narrow phone-sized window.
- **Tests:** run `node tests/physics.test.js`, `node tests/crowd.test.js` and `node tests/main.test.js`. I added no drawing test, as how the figures look needs a visual check.
- **Beam tipping:** the earlier runs' estimate still stands that one wave can tip an unattended beam. That could interrupt your visual check; lowering `SILHOUETTE_MASS` in `js/config.js` to about 0.2 should prevent it.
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
- Crowd drawing (`drawCrowd` in `js/renderer.js`): small ink figures (head, body, arms, legs), height `beamLength * 0.04` (min 18 px). `walking`/`leaving` swing legs and arms by distance walked and fade out past a beam end; `standing`/`sliding` hold a still pose. Not yet seen in a browser.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button stub (`state.muted`, `HUD.onMuteChange`, optional `Mediocrity.Audio.setMuted`).

- `tests/physics.test.js` (`node tests/physics.test.js`, no dependencies): torque, damping, mass tiers, zones, soft reset, playtime clock, and classic-script/`file://` checks on `index.html` and `js/*.js`.
- `goldenMeanStreak` now resets on leaving the Golden Mean and in `resetWorld` (it never reset before).

### Broken or unfinished
- Playtime is not saved between sessions; Vibe Pack drawer and audio are later milestones (tapping the clock currently drops an item).

### Next
- Run `node tests/physics.test.js`, `node tests/crowd.test.js` and `node tests/main.test.js`; fix any failures.
- Open `index.html` and ch
[...rest of STATE.md cut...]

## Recent decisions
None recorded yet.

## Files named in the task
### `tests/crowd.test.js`
```
'use strict';

// Run from the project folder:  node tests/crowd.test.js
// No dependencies. The game stays classic-script; the files are evaluated in a vm context.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadGame() {
  const context = vm.createContext({});
  for (const file of ['js/config.js', 'js/crowd.js']) {
    const filename = path.join(ROOT, file);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  }
  return context.Mediocrity;
}

const { Config, Crowd } = loadGame();
const { WALKING, STANDING, LEAVING } = Crowd.STATES;
const SETTINGS = Config.CROWD;

// Mulberry32: small seedable generator
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// rng fixed at 0.5 gives a jitter of exactly 1
function steadyCrowd() {
  return Crowd.createCrowd({ rng: () => 0.5 });
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' != ' + expected);
}

test('spawn takes its defaults from config', () => {
  const figure = Crowd.spawn(steadyCrowd());
  assert.equal(figure.x, SETTINGS.SPAWN_X);
  assert.equal(figure.speed, SETTINGS.CASUAL_WALK_SPEED);
  assert.equal(figure.mass, SETTINGS.SILHOUETTE_MASS);
  assert.equal(figure.state, WALKING);
  assert.equal(Math.abs(figure.direction), 1);
});

test('the same seed gives the same crowd, with jitter inside its range', () => {
  const build = (seed) => {
    const crowd = Crowd.createCrowd({ rng: seeded(seed) });
    for (let i = 0; i < 50; i++) {
      Crowd.spawn(crowd);
    }
    Crowd.update(crowd, 3);
    return crowd.figures.map((f) => [f.x, f.direction, f.speedJitter]);
  };

  const first = build(7);
  assert.deepEqual(build(7), first);
  assert.notDeepEqual(build(8), first);

  const jitters = first.map((f) => f[2]);
  assert.ok(new Set(jitters).size > 1);
  for (const jitter of jitters) {
    assert.ok(Math.abs(jitter - 1) <= SETTINGS.SPEED_JITTER);
  }
});

test('walking figures move by direction, speed, jitter and dt', () => {
  const crowd = Crowd.createCrowd({ rng: () => 0.75 });
  const figure = Crowd.spawn(crowd, { direction: -1, speed: 0.2 });
  Crowd.update(crowd, 2);
  near(figure.x, -0.2 * (1 + 0.5 * SETTINGS.SPEED_JITTER) * 2);
});

test('standing figures stay put and bad dt values do nothing', () => {
  const crowd = steadyCrowd();
  const standing = Crowd.spawn(crowd, { x: 0.3, state: STANDING });
  const walking = Crowd.spawn(crowd, { x: -0.3 });
  Crowd.update(crowd, 5);
  assert.equal(standing.x, 0.3);

  const before = walking.x;
  for (const dt of [0, -1, NaN, Infinity, undefined]) {
    Crowd.update(crowd, dt);
  }
  assert.equal(walking.x, before);
});

test('walking figures reverse at both ends, keeping the overshoot', () => {
  for (const side of [-1, 1]) {
    const crowd = steadyCrowd();
    const figure = Crowd.spawn(crowd, { x: 0.95 * side, direction: side, speed: 0.1 });
    Crowd.update(crowd, 1);
    near(figure.x, 0.95 * side);
    assert.equal(figure.direction, -side);
    assert.equal(crowd.figures.length, 1);
  }
});

test('a walking figure that starts past an end walks onto the beam', () => {
  const crowd = steadyCrowd();
  const figure = Crowd.spawn(crowd, { x: -1.05, direction: 1, speed: 0.1 });
  assert.equal(figure.offBeam, true);
  Crowd.update(crowd, 1);
  near(figure.x, -0.95);
  assert.equal(figure.direction, 1);
  assert.equal(figure.offBeam, false);
});

test('leaving figures despawn only once past the margin', () => {
  for (const side of [-1, 1]) {
    const crowd = steadyCrowd();
    const figure = Crowd.spawn(crowd, { x: 0.99 * side, direction: side, speed: 0.01, state: LEAVING });
    Crowd.update(crowd, 2);
    assert.equal(figure.offBeam, true);
    assert.equal(figure.direction, side);
    assert.equal(crowd.figures.length, 1);
    assert.equal(Crowd.getTotalMass(crowd), 0);

    Crowd.update(crowd, SETTINGS.DESPAWN_MARGIN / 0.01);
    assert.equal(crowd.figures.length, 0);
  }
});

test('despawning one figure does not skip the others', () => {
  const crowd = steadyCrowd();
  const stays = Crowd.spawn(crowd, { x: 0, direction: 1, speed: 0.1 });
  Crowd.spawn(crowd, { x: 1.07, direction: 1, speed: 0.1, state: LEAVING });
  const figures = crowd.figures;
  Crowd.update(crowd, 1);
  assert.equal(crowd.figures, figures);
  assert.deepEqual(figures.map((f) => f.id), [stays.id]);
  near(stays.x, 0.1);
});

const STEP = Config.LOOP.FIXED_DT;

// Steps the crowd and records every figure as it first appears
function runWaves(crowd, seconds) {
  const seen = new Set();
  const arrivals = [];
  for (let i = 1; i <= Math.round(seconds / STEP); i++) {
    Crowd.update(crowd, STEP);
    for (const figure of crowd.figures) {
      if (!seen.has(figure.id)) {
        seen.add(figure.id);
        arrivals.push({ time: i * STEP, ...figure });
      }
    }
  }
  return arrivals;
}

// Splits arrivals wherever the gap is too long to be stagger within one wave
function groupWaves(arrivals) {
  const waves = [];
  let last = -Infinity;
  for (const arrival of arrivals) {
    if (arrival.time - last > SETTINGS.WAVE_STAGGER_MAX_SEC + 2 * STEP) {
      waves.push([]);
    }
    waves[waves.length - 1].push(arrival);
    last = arrival.time;
  }
  return waves;
}

test('commute waves arrive on schedule, staggered, all heading one way', () => {
  const crowd = Crowd.createCrowd({ rng: seeded(11) });
  const waves = groupWaves(runWaves(crowd, 600));
  // The run may cut the final wave short
  waves.pop();
  assert.ok(waves.length > 30);

  const first = waves[0][0].time;
  assert.ok(first >= SETTINGS.WAVE_INTERVAL_MIN_SEC - STEP);
  assert.ok(first <= SETTINGS.WAVE_INTERVAL_MAX_SEC + STEP);

  waves.forEach((wave, index) => {
    assert.ok(wave.length >= SETTINGS.WAVE_SIZE_MIN && wave.length <= SETTINGS.WAVE_SIZE_MAX);
    assert.equal(new Set(wave.map((f) => f.direction)).size, 1);
    assert.ok(new Set(wave.map((f) => f.speedJitter)).size > 1);

    wave.forEach((figure, i) => {
      assert.equal(figure.x, SETTINGS.SPAWN_X);
      assert.equal(figure.speed, SETTINGS.CASUAL_WALK_SPEED);
      assert.equal(figure.state, LEAVING);
      if (i > 0) {
        const gap = figure.time - wave[i - 1].time;
        assert.ok(gap >= SETTINGS.WAVE_STAGGER_MIN_SEC - STEP - 1e-9, 'gap ' + gap);
        assert.ok(gap <= SETTINGS.WAVE_STAGGER_MAX_SEC + STEP + 1e-9, 'gap ' + gap);
      }
    });

    if (index > 0) {
      const interval = wave[0].time - waves[index - 1][0].time;
      assert.ok(interval >= SETTINGS.WAVE_INTERVAL_MIN_SEC - STEP, 'interval ' + interval);
      assert.ok(interval <= SETTINGS.WAVE_INTERVAL_MAX_SEC + STEP, 'interval ' + interval);
    }
  });

  assert.deepEqual(new Set(waves.map((w) => w[0].direction)), new Set([-1, 1]));
  assert.ok(new Set(waves.map((w) => w.length)).size > 1);
});

test('commuters are removed after walking off the beam', () => {
  const crowd = Crowd.createCrowd({ rng: seeded(3) });
  const arrivals = runWaves(crowd, 300);
  const slowest = SETTINGS.CASUAL_WALK_SPEED * (1 - SETTINGS.SPEED_JITTER);
  const longestWalk = (Config.PHYSICS.BEAM_MAX_X + SETTINGS.DESPAWN_MARGIN) / slowest;
  const alive = new Set(crowd.figures.map((f) => f.id));

  const old = arrivals.filter((f) => 300 - f.time > longestWalk + STEP);
  assert.ok(old.length > 0);
  assert.ok(old.every((f) => !alive.has(f.id)));
  assert.ok(crowd.figures.every((f) => Math.abs(f.x) <= Config.PHYSICS.BEAM_MAX_X + SETTINGS.DESPAWN_MARGIN));
});

test('one long step starts at most one wave', () => {
  const crowd = steadyCrowd();
  Crowd.update(crowd, 1000);
  assert.equal(crowd.figures.length, 1);
  assert.ok(crowd.figures.length + crowd.pending.length <= SETTINGS.WAVE_SIZE_MAX);
  assert.ok(crowd.timeToNextWave >= SETTINGS.WAVE_INTERVAL_MIN_SEC);
});

test('total mass and centre of mass', () => {
  const crowd = steadyCrowd();
  assert.equal(Crowd.getTotalMass(crowd), 0);
  assert.equal(Crowd.getCenterOfMass(crowd), 0);

  Crowd.spawn(crowd, { x: -0.2 });
  Crowd.spawn(crowd, { x: 0.5, state: STANDING });
  Crowd.spawn(crowd, { x: 0.6, state: STANDING });
  near(Crowd.getTotalMass(crowd), 3 * SETTINGS.SILHOUETTE_MASS);
  near(Crowd.getCenterOfMass(crowd), 0.3);

  // Off-beam and soft-reset figures carry no weight
  Crowd.spawn(crowd, { x: 1.05, state: STANDING });
  crowd.figures[0].state = 'sliding';
  near(Crowd.getTotalMass(crowd), 2 * SETTINGS.SILHOUETTE_MASS);
  near(Crowd.getCenterOfMass(crowd), 0.55);
});
```

- `tests/physics.test.js` (code, 20664 bytes, tags: tests)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
