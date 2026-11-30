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
  for (const file of ['js/config.js', 'js/physics.js', 'js/crowd.js']) {
    const filename = path.join(ROOT, file);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  }
  return context.Mediocrity;
}

const { Config, Physics, Crowd } = loadGame();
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

// -----------------------------------------------------------------------------
// Plank sides
// -----------------------------------------------------------------------------
test('the side follows x, with both plank edges counting as the plank', () => {
  const { LEFT, RIGHT, PLANK } = Crowd.SIDES;
  assert.equal(SETTINGS.PLANK_LEFT_X, Config.PHYSICS.BEAM_MIN_X);
  assert.equal(SETTINGS.PLANK_RIGHT_X, Config.PHYSICS.BEAM_MAX_X);

  for (const [x, side] of [[-1.01, LEFT], [-1, PLANK], [0, PLANK], [1, PLANK], [1.01, RIGHT]]) {
    const figure = Crowd.spawn(steadyCrowd(), { x });
    assert.equal(figure.side, side, 'x ' + x);
    assert.equal(figure.offBeam, side !== PLANK, 'x ' + x);
  }
});

test('the side updates as a figure walks onto and off the plank', () => {
  const crowd = steadyCrowd();
  const arriving = Crowd.spawn(crowd, { x: -1.05, direction: 1, speed: 0.1 });
  const departing = Crowd.spawn(crowd, { x: 0.99, direction: 1, speed: 0.03, state: LEAVING });
  Crowd.update(crowd, 1);
  assert.equal(arriving.side, Crowd.SIDES.PLANK);
  assert.equal(departing.side, Crowd.SIDES.RIGHT);
});

test('populateSides places idle figures on both sides, which stay and weigh nothing', () => {
  const crowd = Crowd.populateSides(steadyCrowd());
  assert.equal(crowd.figures.length, 2 * SETTINGS.SIZE_PER_SIDE);

  for (const [side, direction] of [[Crowd.SIDES.LEFT, 1], [Crowd.SIDES.RIGHT, -1]]) {
    const members = crowd.figures.filter((f) => f.side === side);
    assert.equal(members.length, SETTINGS.SIZE_PER_SIDE);
    assert.equal(new Set(members.map((f) => f.x)).size, SETTINGS.SIZE_PER_SIDE);
    assert.ok(members.every((f) => f.state === Crowd.STATES.IDLE && f.direction === direction));
  }

  const before = crowd.figures.map((f) => f.x);
  Crowd.update(crowd, 5);
  assert.deepEqual(crowd.figures.slice(0, before.length).map((f) => f.x), before);
  // The only weight is from any commuter that update() has just added
  const commuters = crowd.figures.length - before.length;
  near(Crowd.getTotalMass(crowd), commuters * SETTINGS.SILHOUETTE_MASS);
});

test('every state but jumping weighs on the plank, in both mass readouts', () => {
  const { IDLE, CROSSING, ON_PLANK, JUMPING } = Crowd.STATES;
  for (const [state, weight] of [[IDLE, 1], [CROSSING, 1], [ON_PLANK, 1], [JUMPING, 0]]) {
    const crowd = steadyCrowd();
    Crowd.spawn(crowd, { x: 0.5, state });
    const world = Physics.createWorld(Config);
    world.crowd = crowd.figures;

    near(Crowd.getTotalMass(crowd), weight * SETTINGS.SILHOUETTE_MASS);
    near(Physics.computeTorque(world).totalMass, weight * SETTINGS.SILHOUETTE_MASS);
  }
});

// -----------------------------------------------------------------------------
// Crossing between sides
// -----------------------------------------------------------------------------
const SPACING = SETTINGS.MIN_SPACING;
const OUTERMOST = SETTINGS.PLANK_RIGHT_X + 2 * SETTINGS.SIZE_PER_SIDE * SPACING;

// Runs fn with that JUMP_CHANCE, then restores the configured one
function withJumpChance(chance, fn) {
  const configured = SETTINGS.JUMP_CHANCE;
  SETTINGS.JUMP_CHANCE = chance;
  try {
    fn();
  } finally {
    SETTINGS.JUMP_CHANCE = configured;
  }
}

// Spacing does not apply to a figure in the air
function assertCrossersApart(crowd, when) {
  for (const crosser of crowd.figures.filter((f) => f.state === Crowd.STATES.CROSSING)) {
    for (const other of crowd.figures) {
      if (other !== crosser && other.state !== Crowd.STATES.JUMPING) {
        const gap = Math.abs(other.x - crosser.x);
        assert.ok(gap >= SPACING - 1e-9, 'figures ' + crosser.id + '/' + other.id + ' gap ' + gap + ' at ' + when);
      }
    }
  }
}

function assertApart(figures, when) {
  const grounded = figures.filter((f) => f.state !== Crowd.STATES.JUMPING);
  const xs = grounded.map((f) => f.x).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    assert.ok(xs[i] - xs[i - 1] >= SPACING - 1e-9, 'gap ' + (xs[i] - xs[i - 1]) + ' at ' + when);
  }
}

// An idle side member, `spots` places out, that is ready to cross at once
function ready(crowd, side, spots, options) {
  const x = side * (SETTINGS.PLANK_RIGHT_X + spots * SPACING);
  const figure = Crowd.spawn(crowd, { x, state: Crowd.STATES.IDLE, ...options });
  figure.restTime = 0;
  return figure;
}

test('a side member walks across at the configured speed, settles and waits again', () => {
  const { IDLE, CROSSING } = Crowd.STATES;
  for (const from of [-1, 1]) {
    const crowd = steadyCrowd();
    crowd.timeToNextWave = 1000;
    const figure = ready(crowd, from, 1);

    Crowd.update(crowd, STEP);
    assert.equal(figure.state, CROSSING);
    assert.equal(figure.direction, -from);

    const start = figure.x;
    Crowd.update(crowd, 1);
    near(figure.x, start - from * SETTINGS.CASUAL_WALK_SPEED);

    for (let i = 0; figure.state === CROSSING; i++) {
      assert.ok(i < 40, 'never arrived');
      Crowd.update(crowd, 1);
    }
    assert.equal(figure.state, IDLE);
    assert.equal(figure.side, from < 0 ? Crowd.SIDES.RIGHT : Crowd.SIDES.LEFT);
    near(figure.x, -from * OUTERMOST);
    assert.equal(figure.direction, from);
    assert.ok(figure.restTime >= SETTINGS.CROSS_WAIT_MIN_SEC);

    const settled = figure.x;
    Crowd.update(crowd, SETTINGS.CROSS_WAIT_MIN_SEC / 2);
    assert.equal(figure.x, settled);
  }
});

test('only the member nearest the plank sets off, and a faster follower queues', () => {
  const { IDLE, CROSSING } = Crowd.STATES;
  const crowd = steadyCrowd();
  crowd.timeToNextWave = 1000;
  const slow = ready(crowd, -1, 1, { speed: 0.05 });
  const fast = ready(crowd, -1, 2, { speed: 0.2 });

  Crowd.update(crowd, STEP);
  assert.equal(slow.state, CROSSING);
  assert.equal(fast.state, IDLE);

  let together = false;
  for (let i = 0; slow.state === CROSSING || fast.state === CROSSING; i++) {
    assert.ok(i < 6000, 'never arrived');
    Crowd.update(crowd, STEP);
    together = together || (slow.state === CROSSING && fast.state === CROSSING);
    assertCrossersApart(crowd, i * STEP);
  }
  assert.ok(together);
  assert.equal(fast.side, Crowd.SIDES.RIGHT);
  near(slow.x - fast.x, SPACING);
});

test('crossers on opposite sides take turns', () => {
  const { CROSSING } = Crowd.STATES;
  const crowd = steadyCrowd();
  crowd.timeToNextWave = 1000;
  const left = ready(crowd, -1, 3);
  const right = ready(crowd, 1, 3);

  Crowd.update(crowd, STEP);
  assert.equal([left, right].filter((f) => f.state === CROSSING).length, 1);
  for (let i = 0; i < 30; i++) {
    Crowd.update(crowd, 1);
    assert.ok([left, right].filter((f) => f.state === CROSSING).length <= 1);
  }
});

test('nobody sets off while a commuter is out, and a due wave waits for crossers', () => {
  const { IDLE, CROSSING } = Crowd.STATES;
  const crowd = steadyCrowd();
  crowd.timeToNextWave = 1000;
  const commuter = Crowd.spawn(crowd, { x: 0.9, direction: 1, state: LEAVING });
  const figure = ready(crowd, -1, 1);

  Crowd.update(crowd, STEP);
  assert.equal(figure.state, IDLE);
  for (let i = 0; crowd.figures.includes(commuter); i++) {
    assert.ok(i < 10, 'commuter never left');
    Crowd.update(crowd, 1);
  }
  Crowd.update(crowd, STEP);
  assert.equal(figure.state, CROSSING);

  crowd.timeToNextWave = 0;
  for (let i = 0; figure.state === CROSSING; i++) {
    assert.ok(i < 40, 'never arrived');
    assert.equal(crowd.figures.length, 1);
    assert.equal(crowd.pending.length, 0);
    Crowd.update(crowd, 1);
  }
  assert.ok(crowd.figures.length + crowd.pending.length > 1, 'the held wave started');
});

function runLong(seeds) {
  const { CROSSING } = Crowd.STATES;
  for (const seed of seeds) {
    const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(seed) }));
    const members = Array.from(crowd.figures);
    const arrivals = { left: 0, right: 0 };
    const crossed = new Set();
    let lastArrival = 0;
    let lastWave = 0;
    let most = 0;
    let previousId = crowd.nextId;

    for (let i = 1; i <= Math.round(1800 / STEP); i++) {
      // On the way: walking across, or stopped on the plank
      const underway = members.filter((f) => f.state !== Crowd.STATES.IDLE);
      Crowd.update(crowd, STEP);
      const time = i * STEP;
      assertCrossersApart(crowd, 'seed ' + seed + ' time ' + time);
      assertApart(members, 'seed ' + seed + ' time ' + time);
      assert.ok(Crowd.getOccupancy(crowd) <= SETTINGS.MAX_ON_PLANK);
      most = Math.max(most, members.filter((f) => f.state === CROSSING).length);
      for (const figure of underway) {
        if (figure.state === Crowd.STATES.IDLE) {
          arrivals[figure.side]++;
          crossed.add(figure.id);
          lastArrival = time;
        }
      }
      if (crowd.nextId !== previousId) {
        previousId = crowd.nextId;
        lastWave = time;
      }
      assert.ok(time - lastArrival < 150, 'seed ' + seed + ': crossings stopped at ' + time);
      assert.ok(time - lastWave < 150, 'seed ' + seed + ': waves stopped at ' + time);
    }

    assert.ok(arrivals.left > 0 && arrivals.right > 0);
    assert.equal(crossed.size, members.length, 'seed ' + seed + ': someone never crossed');
    assert.ok(most > 1, 'seed ' + seed + ': never more than one crosser');
    assert.ok(members.every((f) => crowd.figures.includes(f)));
  }
}

test('over a long run crossers never overlap, and crossings and waves both continue', () => {
  runLong([1, 2, 3, 4, 5]);
});

test('the same holds when every stopped member tries to jump', () => {
  withJumpChance(1, () => runLong([1, 2, 3, 4, 5]));
});

// -----------------------------------------------------------------------------
// Plank occupancy
// -----------------------------------------------------------------------------
test('a crosser stops on the wood, stays until its time is up, then walks on', () => withJumpChance(0, () => {
  const { IDLE, CROSSING, ON_PLANK } = Crowd.STATES;
  // 0.25 is below PLANK_STOP_CHANCE, so the crosser stops on the way
  const crowd = Crowd.createCrowd({ rng: () => 0.25 });
  crowd.timeToNextWave = 1e6;
  const figure = ready(crowd, -1, 1);

  for (let i = 0; figure.state !== ON_PLANK; i++) {
    assert.ok(i * STEP < 60, 'never stopped');
    Crowd.update(crowd, STEP);
  }
  assert.equal(figure.side, Crowd.SIDES.PLANK);
  assert.equal(figure.offBeam, false);
  assert.equal(figure.y, undefined); // no height of its own: it is on the wood
  assert.equal(Crowd.getOccupancy(crowd), 1);

  const spot = figure.x;
  const stay = figure.stayTime;
  assert.ok(stay >= SETTINGS.PLANK_STAY_MIN_SEC && stay <= SETTINGS.PLANK_STAY_MAX_SEC);
  Crowd.update(crowd, stay - STEP);
  assert.equal(figure.state, ON_PLANK);
  assert.equal(figure.x, spot);

  Crowd.update(crowd, 2 * STEP);
  assert.equal(figure.state, CROSSING);
  assert.ok(figure.x > spot);

  for (let i = 0; figure.state !== IDLE; i++) {
    assert.ok(i * STEP < 60, 'never arrived');
    Crowd.update(crowd, STEP);
  }
  assert.equal(figure.side, Crowd.SIDES.RIGHT);
  assert.equal(Crowd.getOccupancy(crowd), 0);
}));

test('a full plank queues the rest at the edge, and every member gets across', () => withJumpChance(0, () => {
  for (const from of [-1, 1]) {
    // Everyone stops on the way
    const crowd = Crowd.createCrowd({ rng: () => 0.25 });
    crowd.timeToNextWave = 1e6;
    const members = [];
    for (let spot = 1; spot <= 2 * SETTINGS.SIZE_PER_SIDE; spot++) {
      members.push(ready(crowd, from, spot));
    }

    const waiting = new Set(members);
    const headX = from * (SETTINGS.PLANK_RIGHT_X + SPACING);
    let most = 0;
    let queuedAtEdge = false;
    for (let i = 0; waiting.size > 0; i++) {
      assert.ok(i * STEP < 400, waiting.size + ' members stuck');
      Crowd.update(crowd, STEP);
      assertApart(members, i * STEP);

      const count = Crowd.getOccupancy(crowd);
      most = Math.max(most, count);
      assert.ok(count <= SETTINGS.MAX_ON_PLANK);
      queuedAtEdge = queuedAtEdge || (count === SETTINGS.MAX_ON_PLANK && members.some((f) =>
        f.state === Crowd.STATES.IDLE && Math.abs(f.x - headX) < 1e-9));

      for (const figure of waiting) {
        if (figure.state === Crowd.STATES.IDLE && figure.x * from < 0) {
          waiting.delete(figure);
        }
      }
    }
    assert.equal(most, SETTINGS.MAX_ON_PLANK);
    assert.ok(queuedAtEdge);
  }
}));

// -----------------------------------------------------------------------------
// Jumping off the plank
// -----------------------------------------------------------------------------
// One member that sets off from that side and has just stopped on the plank.
// An rng of 0.25 puts the stop left of the middle, so a jump goes left
function stoppedMember(from) {
  const crowd = Crowd.createCrowd({ rng: () => 0.25 });
  crowd.timeToNextWave = 1e6;
  const figure = ready(crowd, from, 1);
  for (let i = 0; figure.state !== Crowd.STATES.ON_PLANK; i++) {
    assert.ok(i * STEP < 60, 'never stopped');
    Crowd.update(crowd, STEP);
  }
  assert.ok(figure.x < 0);
  return { crowd, figure };
}

test('a jump arc is ballistic under the physics gravity and ends on its target', () => {
  const arc = Physics.createJumpArc(-0.5, 0.05, -1.2, Config.PHYSICS.GROUND_Y, 0.7, Config.PHYSICS);
  const at = (t) => Physics.getJumpArcPoint(arc, t);
  near(at(0).x, -0.5);
  near(at(0).y, 0.05);

  const h = arc.duration / 10;
  for (let i = 1; i < 9; i++) {
    near((at((i + 1) * h).y - 2 * at(i * h).y + at((i - 1) * h).y) / (h * h), -Config.PHYSICS.DROP_GRAVITY);
    near(at((i + 1) * h).x - at(i * h).x, arc.vx * h);
  }
  assert.ok(at(h).y > 0.05, 'rises first');
  near(at(arc.duration - 1e-6).x, at(arc.duration).x - arc.vx * 1e-6);
  assert.ok(Math.abs(at(arc.duration - 1e-6).y - Config.PHYSICS.GROUND_Y) < 1e-4, 'meets the ground');
  assert.equal(at(arc.duration + 1).x, -1.2);
  assert.equal(at(arc.duration + 1).y, Config.PHYSICS.GROUND_Y);
  assert.equal(at(arc.duration + 1).landed, true);
});

test('the ground lies below the plank ends at the tipping angle', () => {
  assert.ok(Config.PHYSICS.GROUND_Y < -Math.sin(Config.PHYSICS.TIPPING_POINT_RAD));
});

test('a jumper flies to the ground on the side it jumps toward and is idle there', () => withJumpChance(1, () => {
  const { IDLE, CROSSING, ON_PLANK, JUMPING } = Crowd.STATES;
  // From the left it jumps back; from the right it jumps ahead
  for (const from of [-1, 1]) {
    const { crowd, figure } = stoppedMember(from);
    const spot = figure.x;
    const tilt = 0.1;

    Crowd.update(crowd, figure.stayTime - STEP, tilt);
    assert.equal(figure.state, ON_PLANK);
    Crowd.update(crowd, 2 * STEP, tilt);
    assert.equal(figure.state, JUMPING);
    assert.equal(figure.x, spot);
    near(figure.y, -spot * Math.sin(tilt));
    assert.equal(figure.direction, -1);
    assert.equal(Crowd.getOccupancy(crowd), 0);
    assert.equal(Crowd.getTotalMass(crowd), 0);

    const start = figure.y;
    let top = start;
    for (let i = 0; figure.state === JUMPING; i++) {
      assert.ok(i * STEP < 5, 'never landed');
      const x = figure.x;
      Crowd.update(crowd, STEP);
      assert.ok(figure.x < x, 'moves toward the left side');
      top = Math.max(top, figure.y);
    }
    assert.ok(top > start);
    assert.equal(figure.state, IDLE);
    assert.equal(figure.side, Crowd.SIDES.LEFT);
    near(figure.x, -OUTERMOST);
    assert.equal(figure.y, Config.PHYSICS.GROUND_Y);
    assert.equal(figure.direction, 1);
    assert.ok(figure.restTime >= SETTINGS.CROSS_WAIT_MIN_SEC);

    // Idle behaviour resumes: it waits, then sets off and steps back onto the wood
    Crowd.update(crowd, SETTINGS.CROSS_WAIT_MIN_SEC / 2);
    near(figure.x, -OUTERMOST);
    figure.restTime = 0;
    Crowd.update(crowd, STEP);
    assert.equal(figure.state, CROSSING);
    for (let i = 0; figure.side !== Crowd.SIDES.PLANK; i++) {
      assert.ok(i * STEP < 20, 'never reached the plank');
      Crowd.update(crowd, STEP);
    }
    assert.equal(figure.y, undefined);
  }
}));

test('a member that does not jump stays put until its stop ends', () => withJumpChance(0, () => {
  const { crowd, figure } = stoppedMember(-1);
  const spot = figure.x;
  while (figure.stayTime > STEP) {
    Crowd.update(crowd, STEP);
    assert.equal(figure.state, Crowd.STATES.ON_PLANK);
    assert.equal(figure.x, spot);
    assert.equal(figure.y, undefined);
  }
}));

test('with no room to land, a would-be jumper walks on', () => withJumpChance(1, () => {
  const { crowd, figure } = stoppedMember(-1);
  const waiting = ready(crowd, -1, 1);
  waiting.restTime = 1000;

  Crowd.update(crowd, figure.stayTime + STEP);
  assert.equal(figure.state, Crowd.STATES.CROSSING);
}));

// -----------------------------------------------------------------------------
// Specified values (literals, so a config change cannot pass unnoticed)
// -----------------------------------------------------------------------------
test('each silhouette has a mass of exactly 1.0', () => {
  assert.equal(SETTINGS.SILHOUETTE_MASS, 1.0);
  const crowd = Crowd.createCrowd({ rng: seeded(5) });
  const arrivals = runWaves(crowd, 60);
  assert.ok(arrivals.length > 0);
  assert.ok(arrivals.every((f) => f.mass === 1.0));
  assert.equal(Crowd.spawn(steadyCrowd()).mass, 1.0);
});

test('seeded waves have 4-7 figures and arrive 12-18 s apart', () => {
  const sizes = new Set();
  for (const seed of [1, 2, 3]) {
    const waves = groupWaves(runWaves(Crowd.createCrowd({ rng: seeded(seed) }), 600));
    waves.pop(); // may be cut short

    let previous = 0; // the first interval is measured from the start
    for (const wave of waves) {
      sizes.add(wave.length);
      const interval = wave[0].time - previous;
      assert.ok(interval >= 12 - STEP && interval <= 18 + STEP, 'seed ' + seed + ' interval ' + interval);
      previous = wave[0].time;
    }
  }
  assert.deepEqual([...sizes].sort(), [4, 5, 6, 7]);
});

test('the lowest and highest rng values give the limits of both ranges', () => {
  for (const [value, size, interval] of [[0, 4, 12], [0.999999, 7, 18]]) {
    const crowd = Crowd.createCrowd({ rng: () => value });
    assert.ok(Math.abs(crowd.timeToNextWave - interval) < 1e-4);
    Crowd.update(crowd, crowd.timeToNextWave);
    assert.equal(crowd.figures.length + crowd.pending.length, size);
    assert.ok(Math.abs(crowd.timeToNextWave - interval) < 1e-4);
  }
});

test('every member of a wave walks to the same end and is removed there', () => {
  const ends = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const crowd = Crowd.createCrowd({ rng: seeded(seed) });
    // Step until the whole first wave is on the beam
    for (let i = 0; crowd.figures.length === 0 || crowd.pending.length > 0; i++) {
      assert.ok(i * STEP < 22, 'no complete wave');
      Crowd.update(crowd, STEP);
    }
    const wave = Array.from(crowd.figures);
    const end = wave[0].direction;
    ends.add(end);
    assert.ok(wave.length >= 4 && wave.length <= 7);

    const lastX = new Map(wave.map((f) => [f, f.x]));
    for (let i = 0; wave.some((f) => crowd.figures.includes(f)); i++) {
      assert.ok(i * STEP < 20, 'wave never left');
      Crowd.update(crowd, STEP);
      for (const figure of wave) {
        if (crowd.figures.includes(figure)) {
          assert.equal(figure.direction, end);
          assert.ok(figure.x * end > lastX.get(figure) * end, 'moved away from the shared end');
          lastX.set(figure, figure.x);
        }
      }
    }

    // Last seen within one step of the removal line, beyond the shared end
    const limit = Config.PHYSICS.BEAM_MAX_X + SETTINGS.DESPAWN_MARGIN;
    const stride = SETTINGS.CASUAL_WALK_SPEED * (1 + SETTINGS.SPEED_JITTER) * STEP;
    for (const x of lastX.values()) {
      assert.ok(x * end <= limit && x * end > limit - stride - 1e-9, 'removed at ' + x);
    }
  }
  assert.deepEqual(ends, new Set([-1, 1]));
});

// -----------------------------------------------------------------------------
// Crowd weight in the physics step
// -----------------------------------------------------------------------------
test('a silhouette shifts the centre of gravity and tilts the beam in the physics step', () => {
  for (const side of [-1, 1]) {
    const world = Physics.createWorld(Config);
    const control = Physics.createWorld(Config);
    const crowd = steadyCrowd();
    Physics.placeObject(world, 'medium', -0.2 * side);
    Physics.placeObject(control, 'medium', -0.2 * side);
    Crowd.spawn(crowd, { x: 0.9 * side, state: STANDING });

    near(Physics.computeTorque(world).centerOfGravity, -0.2 * side);
    near(Physics.computeTorque(world, crowd).centerOfGravity, (-0.7 + 0.9) * side / 4.5);

    Physics.step(world, STEP, crowd);
    Physics.step(control, STEP);
    near(world.crowdTorque, 0.9 * side);
    near(world.externalTorque, 0.2 * side);
    // The silhouette outweighs the item, so the beam tips the other way
    assert.ok(world.theta * side > 0);
    assert.ok(control.theta * side < 0);
  }
});

test('a commute wave carries the centre of gravity toward its end', () => {
  const crowd = Crowd.createCrowd({ rng: seeded(11) });
  const world = Physics.createWorld(Config);
  const tick = () => {
    Crowd.update(crowd, STEP);
    Physics.step(world, STEP, crowd);
  };

  // New arrivals enter at the centre, so measure once the whole wave is on the beam
  for (let i = 0; crowd.figures.length === 0 || crowd.pending.length > 0; i++) {
    assert.ok(i * STEP < 22, 'no complete wave');
    tick();
  }
  const end = crowd.figures[0].direction;
  const before = Physics.computeTorque(world, crowd).centerOfGravity;
  assert.ok(before * end > 0);

  for (let i = 0; i < Math.round(1 / STEP); i++) {
    tick();
  }
  const after = Physics.computeTorque(world, crowd).centerOfGravity;
  assert.ok(after * end > before * end, 'centre of gravity kept moving toward the end');
  assert.ok(world.crowdTorque * end > 0);
  assert.ok(world.theta * end > 0, 'beam tips toward the wave');
  assert.equal(world.mode, 'active');
});
