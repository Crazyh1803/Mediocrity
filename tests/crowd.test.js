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

const STEP = Config.LOOP.FIXED_DT;

// Steps the crowd and records every figure as it first appears, then takes it
// off the plank so that every wave has room to arrive at full size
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
    crowd.figures.length = 0;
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

test('commute waves arrive on schedule, staggered, heading to alternate ends', () => {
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
    wave.slice(1).forEach((f, i) => assert.equal(f.direction, -wave[i].direction));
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

test('the side updates as a figure walks onto the plank', () => {
  const crowd = steadyCrowd();
  const arriving = Crowd.spawn(crowd, { x: -1.05, direction: 1, speed: 0.1 });
  Crowd.update(crowd, 1);
  assert.equal(arriving.side, Crowd.SIDES.PLANK);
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

test('nobody sets off while a commuter is out, and a due wave waits for crossers', () => withJumpChance(1, () => {
  const { IDLE, CROSSING } = Crowd.STATES;
  const crowd = steadyCrowd();
  crowd.timeToNextWave = 1000;
  const commuter = Crowd.spawn(crowd, { x: 0.9, direction: 1, state: LEAVING });
  const figure = ready(crowd, -1, 1);

  Crowd.update(crowd, STEP);
  assert.equal(figure.state, IDLE);
  for (let i = 0; commuter.state !== STANDING; i++) {
    assert.ok(i < 10, 'commuter never left');
    Crowd.update(crowd, 1);
  }
  Crowd.update(crowd, STEP);
  assert.equal(figure.state, CROSSING);

  crowd.timeToNextWave = 0;
  for (let i = 0; figure.state === CROSSING; i++) {
    assert.ok(i < 40, 'never arrived');
    assert.equal(crowd.figures.length, 2);
    assert.equal(crowd.pending.length, 0);
    Crowd.update(crowd, 1);
  }
  assert.ok(crowd.figures.length + crowd.pending.length > 2, 'the held wave started');
}));

// Crossings only: commuters stay on the plank as walkers, which blocks crossing
function runLong(seeds) {
  const { CROSSING } = Crowd.STATES;
  for (const seed of seeds) {
    const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(seed) }));
    crowd.timeToNextWave = 1e9;
    const members = Array.from(crowd.figures);
    const arrivals = { left: 0, right: 0 };
    const crossed = new Set();
    let lastArrival = 0;
    let most = 0;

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
      assert.ok(time - lastArrival < 150, 'seed ' + seed + ': crossings stopped at ' + time);
    }

    assert.ok(arrivals.left > 0 && arrivals.right > 0);
    assert.equal(crossed.size, members.length, 'seed ' + seed + ': someone never crossed');
    assert.ok(most > 1, 'seed ' + seed + ': never more than one crosser');
    assert.ok(members.every((f) => crowd.figures.includes(f)));
  }
}

test('over a long run crossers never overlap, and crossings continue', () => {
  runLong([1, 2, 3, 4, 5]);
});

test('with both front spots taken, one side steps back and crossing resumes', () => {
  const { IDLE, CROSSING } = Crowd.STATES;
  for (const from of [-1, 1]) {
    const crowd = steadyCrowd();
    crowd.timeToNextWave = 1e6;
    const first = ready(crowd, from, 1);
    const other = ready(crowd, -from, 1);
    other.restTime = 1000;

    for (let i = 0; first.state !== CROSSING; i++) {
      assert.ok(i * STEP < 10, 'deadlocked');
      Crowd.update(crowd, STEP);
      assertApart([first, other], i * STEP);
    }
    assert.equal(other.state, IDLE);
    assert.ok(Math.abs(other.x) >= SETTINGS.PLANK_RIGHT_X + 2 * SPACING - 1e-9);
  }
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
// Side model, occupancy and waiting through whole journeys
// -----------------------------------------------------------------------------
test('side, offBeam, weight and occupancy follow a member across the plank', () => {
  const { IDLE } = Crowd.STATES;
  const { PLANK } = Crowd.SIDES;
  for (const from of [-1, 1]) {
    // An rng of 0.5 is not below PLANK_STOP_CHANCE, so there is no stop
    const crowd = steadyCrowd();
    crowd.timeToNextWave = 1e6;
    const figure = ready(crowd, from, 1);
    const start = figure.side;

    // Setting off counts toward occupancy before the member reaches the wood
    Crowd.update(crowd, STEP);
    assert.equal(figure.side, start);
    assert.equal(Crowd.getOccupancy(crowd), 1);
    assert.equal(Crowd.getTotalMass(crowd), 0);

    const sides = [figure.side];
    for (let i = 0; figure.state !== IDLE; i++) {
      assert.ok(i * STEP < 60, 'never arrived');
      Crowd.update(crowd, STEP);
      const onPlank = figure.side === PLANK;
      assert.equal(figure.side, Crowd.getSide(figure.x));
      assert.equal(figure.offBeam, !onPlank);
      assert.equal(Crowd.getTotalMass(crowd), onPlank ? figure.mass : 0);
      // Stepping off the far edge frees the place, though the walk goes on
      assert.equal(Crowd.getOccupancy(crowd), onPlank || figure.side === start ? 1 : 0);
      if (figure.side !== sides[sides.length - 1]) {
        sides.push(figure.side);
      }
    }
    assert.equal(sides.length, 3);
    assert.equal(sides[1], PLANK);
    assert.notEqual(sides[2], start);
  }
});

test('commuters on the plank do not count toward occupancy', () => {
  const crowd = steadyCrowd();
  Crowd.spawn(crowd, { x: 0, state: LEAVING });
  Crowd.spawn(crowd, { x: 0.5, state: LEAVING });
  assert.equal(Crowd.getOccupancy(crowd), 0);
});

test('a full plank keeps the rest waiting until a place frees up', () => withJumpChance(0, () => {
  const { IDLE, CROSSING, ON_PLANK } = Crowd.STATES;
  assert.equal(SETTINGS.MAX_ON_PLANK, 4);

  for (const from of [-1, 1]) {
    // Everyone stops at the same point, -0.48
    const crowd = Crowd.createCrowd({ rng: () => 0.25 });
    crowd.timeToNextWave = 1e6;
    const members = [1, 2, 3, 4, 5, 6].map((spot) => ready(crowd, from, spot));
    // Someone on the other side, ready only after the first group has begun
    const opposite = ready(crowd, -from, 2 * SETTINGS.SIZE_PER_SIDE);
    opposite.restTime = 0.5;
    const oppositeX = opposite.x;
    const everyone = [...members, opposite];
    const [leader, , , , fifth, sixth] = members;

    for (let i = 0; leader.state !== ON_PLANK; i++) {
      assert.ok(i * STEP < 60, 'never stopped');
      Crowd.update(crowd, STEP);
    }
    leader.stayTime = 1e6; // holds up everyone behind

    for (let i = 0; i < Math.round(60 / STEP); i++) {
      Crowd.update(crowd, STEP);
      assert.ok(Crowd.getOccupancy(crowd) <= SETTINGS.MAX_ON_PLANK);
      assertApart(everyone, i * STEP);
    }

    // Four on the plank, in a line behind the leader
    assert.equal(Crowd.getOccupancy(crowd), 4);
    near(Crowd.getTotalMass(crowd), 4 * SETTINGS.SILHOUETTE_MASS);
    members.slice(0, 4).forEach((figure, place) => {
      assert.equal(figure.side, Crowd.SIDES.PLANK);
      near(figure.x, leader.x + from * place * SPACING);
    });
    // The other two queue at the edge of their side
    [fifth, sixth].forEach((figure, place) => {
      assert.equal(figure.state, IDLE);
      assert.equal(figure.offBeam, true);
      near(figure.x, from * (SETTINGS.PLANK_RIGHT_X + (place + 1) * SPACING));
    });
    assert.equal(opposite.state, IDLE);
    assert.equal(opposite.x, oppositeX);

    // The fifth sets off exactly when the leader steps off the far edge
    const far = from < 0 ? Crowd.SIDES.RIGHT : Crowd.SIDES.LEFT;
    leader.stayTime = STEP / 2;
    for (let i = 0; leader.side !== far; i++) {
      assert.equal(fifth.state, IDLE);
      assert.ok(i * STEP < 60, 'the leader never got across');
      Crowd.update(crowd, STEP);
      assertApart(everyone, i * STEP);
    }
    assert.equal(fifth.state, CROSSING);
    assert.equal(sixth.state, IDLE);
    assert.equal(Crowd.getOccupancy(crowd), 4);

    // All six get across before the other side moves at all
    const arrived = (f) => f.state === IDLE && f.side === far;
    for (let i = 0; !members.every(arrived); i++) {
      assert.ok(i * STEP < 400, 'members stuck');
      assert.equal(opposite.state, IDLE);
      assert.equal(opposite.x, oppositeX);
      Crowd.update(crowd, STEP);
      assert.ok(Crowd.getOccupancy(crowd) <= SETTINGS.MAX_ON_PLANK);
      assertApart(everyone, i * STEP);
    }
  }
}));

// A member from one side, stopped on the chosen half of the plank
function stoppedOnHalf(from, half) {
  const crowd = Crowd.createCrowd({ rng: () => 0.25 });
  crowd.timeToNextWave = 1e6;
  const figure = ready(crowd, from, 1);
  Crowd.update(crowd, STEP);
  assert.equal(figure.state, Crowd.STATES.CROSSING);
  figure.stopX = 0.5 * half;
  for (let i = 0; figure.state !== Crowd.STATES.ON_PLANK; i++) {
    assert.ok(i * STEP < 60, 'never stopped');
    Crowd.update(crowd, STEP);
  }
  near(figure.x, 0.5 * half);
  return { crowd, figure };
}

test('from either origin and on either half, a jumper lands on the nearer side', () => withJumpChance(1, () => {
  const { IDLE, CROSSING, JUMPING } = Crowd.STATES;
  const sideName = { '-1': Crowd.SIDES.LEFT, 1: Crowd.SIDES.RIGHT };

  for (const from of [-1, 1]) {
    for (const toward of [-1, 1]) {
      for (const tilt of [-0.2, 0.2]) {
        const label = 'from ' + from + ' toward ' + toward + ' tilt ' + tilt;
        const { crowd, figure } = stoppedOnHalf(from, toward);
        const spot = figure.x;

        Crowd.update(crowd, figure.stayTime + STEP, tilt);
        assert.equal(figure.state, JUMPING, label);
        assert.equal(figure.direction, toward, label);
        near(figure.x, spot);
        near(figure.y, -spot * Math.sin(tilt));

        // A wave that falls due mid-air is held
        crowd.timeToNextWave = 0;
        let previous = figure.x;
        for (let i = 0; figure.state === JUMPING; i++) {
          assert.ok(i * STEP < 5, 'never landed: ' + label);
          assert.equal(crowd.figures.length, 1, label);
          assert.equal(crowd.pending.length, 0, label);
          assert.equal(Crowd.getTotalMass(crowd), 0, label);
          Crowd.update(crowd, STEP);
          assert.ok((figure.x - previous) * toward > 0, 'flies one way: ' + label);
          assert.ok(figure.side === Crowd.SIDES.PLANK || figure.side === sideName[toward], label);
          assert.ok(figure.y >= Config.PHYSICS.GROUND_Y, 'above the ground: ' + label);
          previous = figure.x;
        }

        assert.equal(figure.state, IDLE, label);
        assert.equal(figure.side, sideName[toward], label);
        assert.equal(figure.offBeam, true, label);
        near(figure.x, toward * OUTERMOST);
        assert.equal(figure.y, Config.PHYSICS.GROUND_Y, label);
        assert.equal(figure.rotation, 0, label);
        assert.equal(figure.direction, -toward, label);
        assert.equal(figure.targetX, undefined, label);
        assert.equal(figure.jump, undefined, label);
        assert.equal(Crowd.getOccupancy(crowd), 0, label);

        // The new side is where its next crossing starts from. Drop the wave
        // that was released on landing, so that it is not in the way
        crowd.figures.splice(1);
        crowd.pending.length = 0;
        crowd.timeToNextWave = 1e6;
        figure.restTime = 0;
        withJumpChance(0, () => {
          for (let i = 0; i === 0 || figure.state !== IDLE; i++) {
            assert.ok(i * STEP < 60, 'never crossed back: ' + label);
            Crowd.update(crowd, STEP);
          }
        });
        assert.equal(figure.side, sideName[-toward], label);
        assert.equal(figure.y, undefined, label);
      }
    }
  }
}));

// A member put straight into mid-crossing, heading right
function rightward(crowd, x, targetX, state, stayTime) {
  const figure = Crowd.spawn(crowd, { x, direction: 1, state });
  figure.targetX = targetX;
  if (stayTime !== undefined) {
    figure.stayTime = stayTime;
  }
  return figure;
}

test('a jump is refused if someone ahead has yet to walk past the landing spot', () => withJumpChance(1, () => {
  const { CROSSING, ON_PLANK } = Crowd.STATES;
  const crowd = steadyCrowd();
  crowd.timeToNextWave = 1e6;
  rightward(crowd, 0.9, OUTERMOST, CROSSING);
  const follower = rightward(crowd, 0.5, OUTERMOST - SPACING, ON_PLANK, STEP / 2);

  Crowd.update(crowd, STEP);
  assert.equal(follower.state, CROSSING);
  assert.equal(follower.jump, undefined);
  assert.equal(follower.targetX, OUTERMOST - SPACING);
}));

test('only one member jumps at a time, and nobody sets off until it lands', () => withJumpChance(1, () => {
  const { IDLE, CROSSING, ON_PLANK, JUMPING } = Crowd.STATES;
  const crowd = steadyCrowd();
  crowd.timeToNextWave = 1e6;
  const leader = rightward(crowd, 0.5, OUTERMOST, ON_PLANK, STEP / 2);
  const follower = rightward(crowd, 0.2, OUTERMOST - SPACING, ON_PLANK, STEP / 2);
  const waiting = ready(crowd, -1, 1);
  const waitingX = waiting.x;

  Crowd.update(crowd, STEP);
  assert.equal(leader.state, JUMPING);
  assert.equal(follower.state, CROSSING);

  for (let i = 0; leader.state === JUMPING; i++) {
    assert.ok(i * STEP < 5, 'never landed');
    assert.equal(waiting.state, IDLE);
    assert.equal(waiting.x, waitingX);
    Crowd.update(crowd, STEP);
  }
  assert.equal(leader.side, Crowd.SIDES.RIGHT);
  near(leader.x, OUTERMOST);
  assert.equal(waiting.state, CROSSING);
}));

test('over long runs every jump lands on the side of the nearer end', () => withJumpChance(1, () => {
  const { IDLE, JUMPING } = Crowd.STATES;
  const landings = { left: 0, right: 0 };

  for (const seed of [1, 2, 3, 4, 5]) {
    const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(seed) }));
    crowd.timeToNextWave = 1e9;
    const members = Array.from(crowd.figures);
    const flights = new Map(); // figure -> { side, x } expected on landing

    for (let i = 1; i <= Math.round(1800 / STEP); i++) {
      // A tilt that swings between the tipping angles
      Crowd.update(crowd, STEP, Config.PHYSICS.TIPPING_POINT_RAD * Math.sin(i * STEP / 7));
      assert.ok(members.filter((f) => f.state === JUMPING).length <= 1);

      for (const figure of members) {
        const flight = flights.get(figure);
        if (figure.state === JUMPING && !flight) {
          // First step in the air: still at the take-off point
          const side = figure.x < 0 ? Crowd.SIDES.LEFT : Crowd.SIDES.RIGHT;
          flights.set(figure, { side, x: figure.jump.arc.toX });
        } else if (figure.state !== JUMPING && flight) {
          assert.equal(figure.state, IDLE);
          assert.equal(figure.side, flight.side, 'seed ' + seed + ' time ' + i * STEP);
          assert.equal(figure.x, flight.x);
          assert.equal(figure.y, Config.PHYSICS.GROUND_Y);
          assertApart(members, 'seed ' + seed + ' landing at ' + i * STEP);
          landings[figure.side]++;
          flights.delete(figure);
        }
      }
    }
  }
  assert.ok(landings.left > 0 && landings.right > 0, JSON.stringify(landings));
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

// -----------------------------------------------------------------------------
// Staying on the plank
// -----------------------------------------------------------------------------
test('walkers and commuters reach both edges and never walk past them', () => withJumpChance(0, () => {
  for (const state of [WALKING, LEAVING]) {
    const crowd = steadyCrowd();
    crowd.timeToNextWave = 1e9;
    const figures = [-1, 1].map((direction) => Crowd.spawn(crowd, { x: 0, direction, state }));
    const reach = new Map(figures.map((f) => [f, { min: 0, max: 0 }]));

    for (let i = 0; i < Math.round(60 / STEP); i++) {
      Crowd.update(crowd, STEP);
      assert.equal(crowd.figures.length, 2);
      for (const figure of figures) {
        assert.equal(figure.side, Crowd.SIDES.PLANK, state + ' left the plank at ' + figure.x);
        reach.get(figure).min = Math.min(reach.get(figure).min, figure.x);
        reach.get(figure).max = Math.max(reach.get(figure).max, figure.x);
      }
    }

    for (const figure of figures) {
      assert.equal(figure.state, WALKING, 'turned back and carries on');
      assert.ok(reach.get(figure).max > 0.99, 'reached the right edge');
      assert.ok(reach.get(figure).min < -0.99, 'reached the left edge');
    }
  }
}));

test('a commuter jumps off either edge, lands on the ground and stays in the scene', () => withJumpChance(1, () => {
  const { JUMPING } = Crowd.STATES;
  for (const end of [-1, 1]) {
    const crowd = steadyCrowd();
    crowd.timeToNextWave = 1e9;
    const figure = Crowd.spawn(crowd, { x: 0.95 * end, direction: end, state: LEAVING });

    for (let i = 0; figure.state === LEAVING; i++) {
      assert.ok(i * STEP < 5, 'never reached the edge');
      assert.equal(figure.side, Crowd.SIDES.PLANK);
      Crowd.update(crowd, STEP);
    }
    assert.equal(figure.state, JUMPING);
    near(figure.x, end);

    for (let i = 0; figure.state === JUMPING; i++) {
      assert.ok(i * STEP < 5, 'never landed');
      Crowd.update(crowd, STEP);
    }
    for (let i = 0; i < Math.round(120 / STEP); i++) {
      Crowd.update(crowd, STEP);
    }
    assert.equal(crowd.figures.length, 1);
    assert.equal(crowd.figures[0], figure);
    assert.equal(figure.state, STANDING);
    assert.equal(figure.side, end < 0 ? Crowd.SIDES.LEFT : Crowd.SIDES.RIGHT);
    near(figure.x, end * OUTERMOST);
    assert.equal(figure.y, Config.PHYSICS.GROUND_Y);
    assert.equal(Crowd.getTotalMass(crowd), 0);
  }
}));

test('a commuter that cannot jump yet turns back instead', () => withJumpChance(1, () => {
  const crowd = steadyCrowd();
  crowd.timeToNextWave = 1e9;
  // Both reach their ends in the same step, and only one may be in the air
  const [first, second] = [-1, 1].map((end) =>
    Crowd.spawn(crowd, { x: 0.999 * end, direction: end, state: LEAVING }));
  Crowd.update(crowd, 0.1);

  assert.equal(first.state, Crowd.STATES.JUMPING);
  assert.equal(second.state, WALKING);
  assert.equal(second.direction, -1);
  assert.equal(second.x, 1);
}));

test('over long runs nobody vanishes and both ends are occupied', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const crowd = Crowd.createCrowd({ rng: seeded(seed) });
    const known = new Set();
    const visited = new Set();

    for (let i = 0; i < Math.round(600 / STEP); i++) {
      Crowd.update(crowd, STEP);
      crowd.figures.forEach((f) => known.add(f));
      assert.equal(crowd.figures.length, known.size, 'seed ' + seed + ': someone vanished');
      let onPlank = 0;
      for (const figure of crowd.figures) {
        if (figure.state === WALKING || figure.state === LEAVING) {
          onPlank++;
          assert.equal(figure.side, Crowd.SIDES.PLANK, 'seed ' + seed + ' walked off at ' + figure.x);
        } else {
          assert.ok(Math.abs(figure.x) <= OUTERMOST + 1e-9, 'seed ' + seed + ' out of play ' + figure.x);
        }
        if (Math.abs(figure.x) > 0.99) {
          visited.add(Math.sign(figure.x));
        }
      }
      assert.ok(onPlank <= SETTINGS.WAVE_SIZE_MAX, 'seed ' + seed + ': ' + onPlank + ' on the plank');
    }
    assert.deepEqual([...visited].sort(), [-1, 1]);
  }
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

test('a commute wave spreads to both ends without tipping the beam', () => {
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
  for (let i = 0; i < Math.round(4 / STEP); i++) {
    tick();
    assert.equal(world.mode, 'active');
  }
  assert.ok(crowd.figures.some((f) => f.x < 0) && crowd.figures.some((f) => f.x > 0));
  assert.ok(Math.abs(world.theta) < Config.PHYSICS.TIPPING_POINT_RAD);
});

// -----------------------------------------------------------------------------
// Hangout states and idle / on-plank poses
// -----------------------------------------------------------------------------
function withCrowdConfig(overrides, fn) {
  const saved = {};
  for (const key of Object.keys(overrides)) {
    saved[key] = SETTINGS[key];
    SETTINGS[key] = overrides[key];
  }
  try {
    fn();
  } finally {
    for (const key of Object.keys(saved)) {
      SETTINGS[key] = saved[key];
    }
  }
}

test('hangout and pose tunables live under Config.CROWD and new states weigh on the plank', () => {
  const { HANGING_OUT, POSING } = Crowd.STATES;
  assert.equal(HANGING_OUT, 'hanging-out');
  assert.equal(POSING, 'posing');
  assert.ok(Array.isArray(SETTINGS.POSES) && SETTINGS.POSES.length >= 3);
  assert.ok(SETTINGS.HANGOUT_WAIT_MIN_SEC > 0 && SETTINGS.HANGOUT_WAIT_MAX_SEC >= SETTINGS.HANGOUT_WAIT_MIN_SEC);
  assert.ok(SETTINGS.HANGOUT_STAY_MIN_SEC > 0 && SETTINGS.HANGOUT_STAY_MAX_SEC >= SETTINGS.HANGOUT_STAY_MIN_SEC);
  assert.ok(SETTINGS.HANGOUT_CHANCE > 0 && SETTINGS.HANGOUT_CHANCE <= 1);
  assert.ok(SETTINGS.HANGOUT_MIDDLE_CHANCE > 0 && SETTINGS.HANGOUT_MIDDLE_CHANCE <= 1);
  assert.ok(SETTINGS.HANGOUT_MIDDLE_RANGE > 0);
  assert.ok(SETTINGS.POSE_WAIT_MIN_SEC > 0 && SETTINGS.POSE_WAIT_MAX_SEC >= SETTINGS.POSE_WAIT_MIN_SEC);
  assert.ok(SETTINGS.POSE_DURATION_MIN_SEC > 0 && SETTINGS.POSE_DURATION_MAX_SEC >= SETTINGS.POSE_DURATION_MIN_SEC);
  assert.ok(SETTINGS.POSE_CHANCE > 0 && SETTINGS.POSE_CHANCE <= 1);

  for (const state of [HANGING_OUT, POSING]) {
    const onPlank = steadyCrowd();
    Crowd.spawn(onPlank, { x: 0.2, state });
    const world = Physics.createWorld(Config);
    world.crowd = onPlank.figures;
    near(Crowd.getTotalMass(onPlank), SETTINGS.SILHOUETTE_MASS);
    near(Physics.computeTorque(world).totalMass, SETTINGS.SILHOUETTE_MASS);

    const onSide = steadyCrowd();
    Crowd.spawn(onSide, { x: -1.2, state });
    near(Crowd.getTotalMass(onSide), 0);
  }
});

test('an idle side member walks to hang out nearer and further from the plank, then returns to idle', () => {
  const { IDLE, HANGING_OUT } = Crowd.STATES;
  withCrowdConfig({
    HANGOUT_CHANCE: 1,
    HANGOUT_MIDDLE_CHANCE: 0,
    HANGOUT_WAIT_MIN_SEC: 0.2,
    HANGOUT_WAIT_MAX_SEC: 0.2,
    HANGOUT_STAY_MIN_SEC: 1.0,
    HANGOUT_STAY_MAX_SEC: 1.0,
    POSE_CHANCE: 0
  }, () => {
    for (const side of [-1, 1]) {
      const crowd = Crowd.createCrowd({ rng: seeded(side < 0 ? 101 : 202) });
      crowd.timeToNextWave = 1e6;
      const figure = Crowd.spawn(crowd, {
        x: side * (SETTINGS.PLANK_RIGHT_X + 5 * SPACING),
        direction: -side,
        state: IDLE
      });
      figure.restTime = 1e6;

      let movedNearer = false;
      let movedFurther = false;
      let stayed = false;
      let returnedToIdle = false;
      let startAbs = Math.abs(figure.x);

      for (let i = 0; i < Math.round(60 / STEP); i++) {
        const prevState = figure.state;
        Crowd.update(crowd, STEP);
        assert.equal(figure.side, side < 0 ? Crowd.SIDES.LEFT : Crowd.SIDES.RIGHT);
        assert.ok(Math.abs(figure.x) <= OUTERMOST + 1e-9);
        assert.ok(Math.abs(figure.x) >= SETTINGS.PLANK_RIGHT_X + SPACING - 1e-9);

        if (prevState === IDLE && figure.state === HANGING_OUT) {
          startAbs = Math.abs(figure.x);
        }
        if (figure.state === HANGING_OUT && figure.hangout.phase === 'staying') {
          stayed = true;
          if (Math.abs(figure.x) < startAbs - 1e-4) {
            movedNearer = true;
          }
          if (Math.abs(figure.x) > startAbs + 1e-4) {
            movedFurther = true;
          }
        }
        if (prevState === HANGING_OUT && figure.state === IDLE) {
          returnedToIdle = true;
          assert.equal(figure.direction, -side);
          assert.equal(figure.hangout, undefined);
          assert.equal(figure.targetX, undefined);
        }
      }

      assert.ok(stayed, 'side ' + side + ' never stayed');
      assert.ok(returnedToIdle, 'side ' + side + ' never returned to idle');
      assert.ok(movedNearer, 'side ' + side + ' never moved nearer the plank');
      assert.ok(movedFurther, 'side ' + side + ' never moved further from the plank');
    }
  });
});

test('figures gather at the plank middle respecting MIN_SPACING, no-passing and MAX_ON_PLANK, then return home', () => {
  const { IDLE, HANGING_OUT } = Crowd.STATES;
  withCrowdConfig({
    HANGOUT_CHANCE: 1,
    HANGOUT_MIDDLE_CHANCE: 1,
    HANGOUT_WAIT_MIN_SEC: 0.2,
    HANGOUT_WAIT_MAX_SEC: 0.5,
    HANGOUT_STAY_MIN_SEC: 4.0,
    HANGOUT_STAY_MAX_SEC: 6.0,
    POSE_CHANCE: 0
  }, () => {
    const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(42) }));
    crowd.timeToNextWave = 1e6;
    for (const f of crowd.figures) {
      f.restTime = 1e6;
    }

    const initialOrder = Array.from(crowd.figures).sort((a, b) => a.x - b.x).map((f) => f.id);
    const homeSides = new Map(crowd.figures.map((f) => [f.id, f.side]));
    let peakOccupancy = 0;
    let peakStayingAtMiddle = 0;
    const gatheredFrom = new Set();
    const returnedHome = new Set();

    for (let i = 0; i < Math.round(120 / STEP); i++) {
      const wasMiddle = new Set(crowd.figures.filter((f) =>
        f.state === HANGING_OUT && f.hangout && f.hangout.kind === 'middle').map((f) => f.id));

      Crowd.update(crowd, STEP);
      assertApart(crowd.figures, 'tick ' + i);

      // Strict no-passing: left-to-right order never changes
      const order = Array.from(crowd.figures).sort((a, b) => a.x - b.x).map((f) => f.id);
      assert.deepEqual(order, initialOrder, 'figures passed each other at tick ' + i);

      const occ = Crowd.getOccupancy(crowd);
      assert.ok(occ <= SETTINGS.MAX_ON_PLANK, 'occupancy exceeded MAX_ON_PLANK: ' + occ);
      peakOccupancy = Math.max(peakOccupancy, occ);

      const stayingMiddle = crowd.figures.filter((f) =>
        f.state === HANGING_OUT && f.hangout && f.hangout.kind === 'middle' && f.hangout.phase === 'staying');
      peakStayingAtMiddle = Math.max(peakStayingAtMiddle, stayingMiddle.length);
      for (const f of stayingMiddle) {
        assert.equal(f.side, Crowd.SIDES.PLANK);
        assert.ok(Math.abs(f.x) <= SETTINGS.HANGOUT_MIDDLE_RANGE + 1e-9, 'not near middle: ' + f.x);
        gatheredFrom.add(f.hangout.homeSide);
      }

      for (const f of crowd.figures) {
        if (wasMiddle.has(f.id) && f.state === IDLE) {
          assert.equal(f.side, homeSides.get(f.id), 'gatherer did not return to its home side');
          returnedHome.add(f.id);
        }
      }
    }

    assert.equal(peakOccupancy, SETTINGS.MAX_ON_PLANK, 'never reached MAX_ON_PLANK gatherers');
    assert.ok(peakStayingAtMiddle >= 2, 'multiple figures never gathered together at the middle');
    assert.deepEqual([...gatheredFrom].sort(), [Crowd.SIDES.LEFT, Crowd.SIDES.RIGHT]);
    assert.ok(returnedHome.size >= 4, 'gatherers did not return home');
  });
});

test('crossings and waves wait for plank-middle gatherers to return, then resume', () => {
  const { IDLE, CROSSING, HANGING_OUT } = Crowd.STATES;
  withCrowdConfig({
    HANGOUT_CHANCE: 1,
    HANGOUT_MIDDLE_CHANCE: 1,
    HANGOUT_WAIT_MIN_SEC: 0.05,
    HANGOUT_WAIT_MAX_SEC: 0.05,
    HANGOUT_STAY_MIN_SEC: 1.5,
    HANGOUT_STAY_MAX_SEC: 1.5,
    POSE_CHANCE: 0
  }, () => {
    const crowd = Crowd.createCrowd({ rng: seeded(9) });
    crowd.timeToNextWave = 1e6;
    const gatherer = Crowd.spawn(crowd, { x: -1.2, direction: 1, state: IDLE });
    const waiter = Crowd.spawn(crowd, { x: 1.2, direction: -1, state: IDLE });
    gatherer.restTime = 1e6;
    waiter.restTime = 1e6;
    waiter.hangoutWait = 1e6;

    // Let gatherer start walking to the plank middle
    for (let i = 0; gatherer.state !== HANGING_OUT; i++) {
      assert.ok(i * STEP < 5, 'gatherer never set off');
      Crowd.update(crowd, STEP);
    }
    assert.equal(gatherer.hangout.kind, 'middle');
    assert.equal(Crowd.getOccupancy(crowd), 1);

    // Now make waiter ready to cross and a wave due
    waiter.restTime = 0;
    crowd.timeToNextWave = 0;

    for (let i = 0; gatherer.state === HANGING_OUT; i++) {
      assert.ok(i * STEP < 60, 'gatherer never returned');
      Crowd.update(crowd, STEP);
      assertApart(crowd.figures, 'tick ' + i);
      if (gatherer.state === HANGING_OUT) {
        assert.equal(waiter.state, IDLE, 'crosser started while gatherer was out');
        assert.equal(crowd.pending.length, 0, 'wave started while gatherer was out');
      }
    }

    // Once gatherer is back on its side, crossing or wave resumes
    Crowd.update(crowd, STEP);
    assert.ok(waiter.state === CROSSING || crowd.pending.length > 0 || crowd.figures.length > 2);
  });
});

test('idle side figures enter posing with a configured pose, hold it, then return to idle', () => {
  const { IDLE, POSING } = Crowd.STATES;
  withCrowdConfig({
    HANGOUT_CHANCE: 0,
    POSE_CHANCE: 1,
    POSE_WAIT_MIN_SEC: 0.2,
    POSE_WAIT_MAX_SEC: 0.2
  }, () => {
    const crowd = Crowd.createCrowd({ rng: seeded(77) });
    crowd.timeToNextWave = 1e6;
    const figure = Crowd.spawn(crowd, { x: -1.2, direction: 1, state: IDLE });
    figure.restTime = 1e6;

    const seenPoses = new Set();
    let cycles = 0;
    for (let i = 0; i < Math.round(180 / STEP); i++) {
      const prevState = figure.state;
      const prevX = figure.x;
      Crowd.update(crowd, STEP);
      assert.equal(figure.x, prevX, 'posing moved figure');

      if (prevState === IDLE && figure.state === POSING) {
        assert.ok(SETTINGS.POSES.includes(figure.pose), 'unknown pose: ' + figure.pose);
        assert.ok(figure.poseTime >= SETTINGS.POSE_DURATION_MIN_SEC - 1e-9);
        assert.ok(figure.poseTime <= SETTINGS.POSE_DURATION_MAX_SEC + 1e-9);
        seenPoses.add(figure.pose);
      } else if (prevState === POSING && figure.state === IDLE) {
        assert.equal(figure.pose, undefined);
        assert.equal(figure.poseTime, undefined);
        cycles++;
      }
    }

    assert.ok(cycles >= 10, 'too few pose cycles: ' + cycles);
    assert.deepEqual([...seenPoses].sort(), Array.from(SETTINGS.POSES).sort());
  });
});

test('an on-plank figure may hold a pose while stopped and clears it when moving on', () => {
  const { ON_PLANK, CROSSING } = Crowd.STATES;
  withCrowdConfig({
    JUMP_CHANCE: 0,
    PLANK_STOP_CHANCE: 1,
    PLANK_STAY_MIN_SEC: 4.0,
    PLANK_STAY_MAX_SEC: 4.0,
    POSE_CHANCE: 1,
    POSE_DURATION_MIN_SEC: 1.5,
    POSE_DURATION_MAX_SEC: 1.5
  }, () => {
    const crowd = Crowd.createCrowd({ rng: () => 0.25 });
    crowd.timeToNextWave = 1e6;
    const figure = ready(crowd, -1, 1);

    for (let i = 0; figure.state !== ON_PLANK; i++) {
      assert.ok(i * STEP < 60, 'never stopped on plank');
      Crowd.update(crowd, STEP);
    }
    assert.equal(figure.state, ON_PLANK);
    assert.ok(SETTINGS.POSES.includes(figure.pose), 'expected pose on plank');

    // Pose finishes before stayTime ends, leaving figure in ON_PLANK with no pose
    Crowd.update(crowd, 1.6);
    assert.equal(figure.state, ON_PLANK);
    assert.equal(figure.pose, undefined);

    // Also verify pose clears immediately if crossing resumes mid-pose
    figure.pose = SETTINGS.POSES[0];
    figure.poseTime = 10;
    figure.stayTime = STEP / 2;
    Crowd.update(crowd, STEP);
    assert.equal(figure.state, CROSSING);
    assert.equal(figure.pose, undefined);
  });
});

test('over a seeded run with default config, crossings, hangouts and poses all occur with strict no-passing', () => {
  const { IDLE, CROSSING, HANGING_OUT, POSING } = Crowd.STATES;
  withJumpChance(0, () => {
    const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(17) }));
    crowd.timeToNextWave = 1e9;
    const members = Array.from(crowd.figures);
    const initialOrder = members.slice().sort((a, b) => a.x - b.x).map((f) => f.id);

    let sawSideHangout = false;
    let sawMiddleHangout = false;
    let sawPosing = false;
    let sawCrossing = 0;

    for (let i = 0; i < Math.round(600 / STEP); i++) {
      const prevCrossing = new Set(members.filter((f) => f.state === CROSSING).map((f) => f.id));
      Crowd.update(crowd, STEP);
      assertApart(members, 'tick ' + i);
      assert.ok(Crowd.getOccupancy(crowd) <= SETTINGS.MAX_ON_PLANK);
      const order = members.slice().sort((a, b) => a.x - b.x).map((f) => f.id);
      assert.deepEqual(order, initialOrder, 'order inverted at tick ' + i);

      for (const f of members) {
        if (f.state === HANGING_OUT && f.hangout) {
          if (f.hangout.kind === 'side') {
            sawSideHangout = true;
          } else if (f.hangout.kind === 'middle' && f.side === Crowd.SIDES.PLANK) {
            sawMiddleHangout = true;
          }
        }
        if (f.state === POSING) {
          sawPosing = true;
          assert.ok(SETTINGS.POSES.includes(f.pose));
        }
        if (prevCrossing.has(f.id) && f.state === IDLE) {
          sawCrossing++;
        }
      }
    }

    assert.ok(sawSideHangout, 'no side hangout occurred');
    assert.ok(sawMiddleHangout, 'no plank-middle hangout occurred');
    assert.ok(sawPosing, 'no posing occurred');
    assert.ok(sawCrossing >= 10, 'crossings were starved: ' + sawCrossing);
  });
});

// -----------------------------------------------------------------------------
// Items on the plank: hopping and leaning
// -----------------------------------------------------------------------------
const SMALL = Config.WEIGHT_TIERS.light.radiusNorm;
const LARGE = Config.WEIGHT_TIERS.heavy.radiusNorm;

test('item thresholds split the weight tiers into small and large', () => {
  const tiers = Config.WEIGHT_TIERS;
  assert.ok(tiers.light.radiusNorm <= SETTINGS.SMALL_OBJECT_MAX_RADIUS);
  assert.ok(tiers.medium.radiusNorm >= SETTINGS.LARGE_OBJECT_MIN_RADIUS);
  assert.ok(SETTINGS.SMALL_OBJECT_MAX_RADIUS < SETTINGS.LARGE_OBJECT_MIN_RADIUS);
  assert.ok(SETTINGS.POSE_SHAPES[SETTINGS.LEAN_POSE]);
});

test('a commuter hops over a small item in an arc that stays on the plank', () => {
  withCrowdConfig({ HOP_CHANCE: 1 }, () => {
    for (const direction of [-1, 1]) {
      const crowd = steadyCrowd();
      crowd.timeToNextWave = 1e6;
      const figure = Crowd.spawn(crowd, { x: 0, direction, state: LEAVING });
      const items = [{ id: 1, x: 0.3 * direction, radius: SMALL }];
      const reach = SMALL + SETTINGS.HOP_CLEARANCE;
      let top = 0;

      for (let i = 0; i < Math.round(5 / STEP); i++) {
        const before = figure.x;
        Crowd.update(crowd, STEP, 0, items);
        assert.ok((figure.x - before) * direction > 0, 'stopped walking');
        if (figure.lift > 0) {
          assert.ok(Math.abs(figure.x - items[0].x) <= reach + 1e-9);
          assert.equal(figure.side, Crowd.SIDES.PLANK);
          assert.equal(figure.state, LEAVING);
          top = Math.max(top, figure.lift);
        }
      }
      assert.ok(top > 0.9 * SETTINGS.HOP_HEIGHT && top <= SETTINGS.HOP_HEIGHT + 1e-9, 'top ' + top);
      assert.equal(figure.hop, undefined);
      assert.equal(figure.lift, undefined);
    }
  });
});

test('no hop for a large item, a failed chance, or a landing past the plank end', () => {
  const cases = [
    { chance: 1, item: { id: 1, x: 0.3, radius: LARGE } },
    { chance: 0, item: { id: 1, x: 0.3, radius: SMALL } },
    { chance: 1, item: { id: 1, x: 0.98, radius: SMALL } }
  ];
  for (const { chance, item } of cases) {
    withCrowdConfig({ HOP_CHANCE: chance, LEAN_CHANCE: 1 }, () => {
      const crowd = steadyCrowd();
      crowd.timeToNextWave = 1e6;
      const figure = Crowd.spawn(crowd, { x: item.x - 0.2, direction: 1, state: LEAVING });
      for (let i = 0; i < Math.round(2.5 / STEP); i++) {
        Crowd.update(crowd, STEP, 0, [item]);
        assert.equal(figure.hop, undefined);
        assert.equal(figure.lean, undefined);
      }
    });
  }
});

test('a crosser whose stop falls inside a hop makes it on landing', () => {
  const { ON_PLANK } = Crowd.STATES;
  withCrowdConfig({ HOP_CHANCE: 1, JUMP_CHANCE: 0, PLANK_STOP_CHANCE: 1, POSE_CHANCE: 0 }, () => {
    const crowd = steadyCrowd(); // The stop is at the plank centre
    crowd.timeToNextWave = 1e6;
    const figure = ready(crowd, -1, 1);
    const items = [{ id: 1, x: -0.02, radius: SMALL }];
    let hopped = false;

    for (let i = 0; figure.state !== ON_PLANK; i++) {
      assert.ok(i * STEP < 30, 'never stopped');
      Crowd.update(crowd, STEP, 0, items);
      hopped = hopped || figure.lift > 0;
    }
    assert.ok(hopped);
    near(figure.x, items[0].x + SMALL + SETTINGS.HOP_CLEARANCE);
    assert.equal(figure.lift, undefined);
  });
});

test('a crosser makes its stop leaning on a large item, then finishes crossing', () => {
  const { IDLE, ON_PLANK, POSING } = Crowd.STATES;
  withCrowdConfig({
    LEAN_CHANCE: 1,
    LEAN_DURATION_MIN_SEC: 2,
    LEAN_DURATION_MAX_SEC: 2,
    JUMP_CHANCE: 0,
    PLANK_STOP_CHANCE: 1,
    POSE_CHANCE: 0,
    HANGOUT_CHANCE: 0
  }, () => {
    const crowd = steadyCrowd();
    crowd.timeToNextWave = 1e6;
    const figure = ready(crowd, -1, 1);
    const items = [{ id: 1, x: -0.4, radius: LARGE }];

    for (let i = 0; figure.state !== POSING; i++) {
      assert.ok(i * STEP < 30, 'never leaned');
      Crowd.update(crowd, STEP, 0, items);
    }
    const gap = items[0].x - figure.x - LARGE;
    assert.ok(gap >= 0 && gap <= SETTINGS.LEAN_REACH + 1e-9, 'gap ' + gap);
    assert.equal(figure.pose, SETTINGS.LEAN_POSE);
    assert.equal(Crowd.getOccupancy(crowd), 1);

    const spot = figure.x;
    Crowd.update(crowd, 1, 0, items);
    assert.equal(figure.state, POSING);
    assert.equal(figure.x, spot);
    Crowd.update(crowd, 1.1, 0, items);
    assert.equal(figure.state, ON_PLANK);
    assert.equal(figure.lean, undefined);
    assert.equal(figure.pose, undefined);

    for (let i = 0; figure.state !== IDLE; i++) {
      assert.ok(i * STEP < 40, 'never arrived');
      Crowd.update(crowd, STEP, 0, items);
      assert.notEqual(figure.state, POSING, 'leaned twice on one item');
    }
    assert.equal(figure.side, Crowd.SIDES.RIGHT);
  });
});

test('an idle figure on the plank leans, returns to idle, and stops early if the item goes', () => {
  const { IDLE, POSING } = Crowd.STATES;
  withCrowdConfig({ LEAN_CHANCE: 1, LEAN_DURATION_MIN_SEC: 2, LEAN_DURATION_MAX_SEC: 2 }, () => {
    for (const removed of [false, true]) {
      const crowd = steadyCrowd();
      crowd.timeToNextWave = 1e6;
      const figure = Crowd.spawn(crowd, { x: 0, direction: 1, state: IDLE });
      const items = [{ id: 1, x: LARGE + 0.01, radius: LARGE }];

      Crowd.update(crowd, STEP, 0, items);
      assert.equal(figure.state, POSING);
      near(Crowd.getTotalMass(crowd), SETTINGS.SILHOUETTE_MASS);

      Crowd.update(crowd, removed ? STEP : 2.1, 0, removed ? [] : items);
      assert.equal(figure.state, IDLE);
      assert.equal(figure.lean, undefined);
      assert.equal(figure.pose, undefined);

      Crowd.update(crowd, STEP, 0, items);
      assert.equal(figure.state, IDLE, 'leaned twice on one item');
    }
  });
});

test('over seeded runs with items on the plank, the crossing rules still hold', () => {
  const { IDLE } = Crowd.STATES;
  const items = [
    { id: 1, x: -0.6, radius: SMALL },
    { id: 2, x: -0.2, radius: LARGE },
    { id: 3, x: 0.25, radius: SMALL },
    { id: 4, x: 0.65, radius: LARGE }
  ];
  withJumpChance(0, () => {
    for (const seed of [1, 2, 3]) {
      const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(seed) }));
      crowd.timeToNextWave = 1e9;
      const members = Array.from(crowd.figures);
      let hops = 0;
      let leans = 0;
      let arrivals = 0;

      for (let i = 0; i < Math.round(900 / STEP); i++) {
        const before = members.map((f) => ({ x: f.x, state: f.state, hop: f.hop, lean: f.lean }));
        Crowd.update(crowd, STEP, 0, items);
        assertApart(members, 'seed ' + seed + ' tick ' + i);
        assert.ok(Crowd.getOccupancy(crowd) <= SETTINGS.MAX_ON_PLANK);
        members.forEach((f, n) => {
          const was = before[n];
          if (was.hop) {
            assert.notEqual(f.x, was.x, 'hung in mid-air, seed ' + seed + ' tick ' + i);
          }
          hops += f.hop && !was.hop ? 1 : 0;
          leans += f.lean && !was.lean ? 1 : 0;
          const crossing = was.state === Crowd.STATES.CROSSING;
          arrivals += crossing && f.state === IDLE ? 1 : 0;
        });
      }
      assert.ok(hops > 0, 'no hops, seed ' + seed);
      assert.ok(leans > 0, 'no leans, seed ' + seed);
      assert.ok(arrivals >= 10, 'crossings stalled, seed ' + seed);
    }
  });
});

// -----------------------------------------------------------------------------
// Gestures and poses: busy runs, timeouts and hop landings
// -----------------------------------------------------------------------------
// Hangouts and poses come round far more often than by default. Gathering at the
// middle stays rarer, since crossings wait while anyone is gathered there
const BUSY = {
  CROSS_WAIT_MIN_SEC: 4,
  CROSS_WAIT_MAX_SEC: 12,
  HANGOUT_WAIT_MIN_SEC: 1,
  HANGOUT_WAIT_MAX_SEC: 3,
  HANGOUT_CHANCE: 0.6,
  HANGOUT_MIDDLE_CHANCE: 0.15,
  HANGOUT_STAY_MIN_SEC: 0.5,
  HANGOUT_STAY_MAX_SEC: 2,
  POSE_WAIT_MIN_SEC: 1,
  POSE_WAIT_MAX_SEC: 3,
  POSE_CHANCE: 0.8,
  LEAN_CHANCE: 1,
  HOP_CHANCE: 1
};

const BUSY_ITEMS = [
  { id: 1, x: -0.6, radius: SMALL },
  { id: 2, x: -0.2, radius: LARGE },
  { id: 3, x: 0.25, radius: SMALL },
  { id: 4, x: 0.65, radius: LARGE }
];

// Both sides populated, no commute waves. onStep sees each member as it was
// before the step: { state, kind (of hangout) }
function runBusy(seed, seconds, onStep) {
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(seed) }));
  crowd.timeToNextWave = 1e9;
  const members = Array.from(crowd.figures);

  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    const before = members.map((f) => ({ state: f.state, kind: f.hangout && f.hangout.kind }));
    Crowd.update(crowd, STEP, 0, BUSY_ITEMS);
    onStep(crowd, members, before, 'seed ' + seed + ' tick ' + i);
  }
  return { crowd, members };
}

test('figures on a side are never within MIN_SPACING during or after hangouts', () => {
  const { IDLE, HANGING_OUT } = Crowd.STATES;
  for (const jumpChance of [SETTINGS.JUMP_CHANCE, 1]) {
    withCrowdConfig({ ...BUSY, JUMP_CHANCE: jumpChance }, () => {
      const finished = { side: 0, middle: 0 };

      for (const seed of [1, 2, 3, 4, 5]) {
        runBusy(seed, 600, (crowd, members, before, when) => {
          // Everyone not in the air, so each side and across both plank edges
          assertApart(members, when);

          members.forEach((figure, n) => {
            if (before[n].state === HANGING_OUT && figure.state === IDLE) {
              finished[before[n].kind]++;
              assert.notEqual(figure.side, Crowd.SIDES.PLANK, 'ended a hangout on the plank, ' + when);
            }
          });
        });
      }

      assert.ok(finished.side > 0, 'no side hangout finished');
      assert.ok(finished.middle > 0, 'no plank-middle hangout finished');
    });
  }
});

test('MAX_ON_PLANK holds with crossings, gatherings, stops, jumps and items together', () => {
  for (const limit of [1, 2, SETTINGS.MAX_ON_PLANK]) {
    withCrowdConfig({ ...BUSY, MAX_ON_PLANK: limit }, () => {
      let peak = 0;
      for (const seed of [1, 2, 3, 4, 5]) {
        runBusy(seed, 600, (crowd, members, before, when) => {
          const occupancy = Crowd.getOccupancy(crowd);
          // Counted from positions too, so as not to rely on getOccupancy alone
          const onWood = members.filter((f) =>
            f.state !== Crowd.STATES.JUMPING && f.side === Crowd.SIDES.PLANK).length;
          assert.ok(occupancy <= limit, 'occupancy ' + occupancy + ' over ' + limit + ', ' + when);
          assert.ok(onWood <= limit, onWood + ' on the plank, limit ' + limit + ', ' + when);
          peak = Math.max(peak, occupancy);
        });
      }
      // The limit was really put to the test
      assert.ok(peak >= Math.min(limit, 2), 'peak only ' + peak + ' with limit ' + limit);
    });
  }
});

test('every configured pose is held for its time, then goes back to idle', () => {
  const { IDLE, POSING } = Crowd.STATES;
  for (const side of [-1, 1]) {
    for (const pose of SETTINGS.POSES) {
      const crowd = steadyCrowd();
      crowd.timeToNextWave = 1e6;
      const x = side * (SETTINGS.PLANK_RIGHT_X + 3 * SPACING);
      const figure = Crowd.spawn(crowd, { x, state: POSING });
      figure.restTime = 1e6;
      figure.pose = pose;
      figure.poseTime = 2;

      Crowd.update(crowd, 1.9);
      assert.equal(figure.state, POSING, pose);
      assert.equal(figure.pose, pose);

      Crowd.update(crowd, 0.2);
      assert.equal(figure.state, IDLE, pose);
      assert.equal(figure.pose, undefined, pose);
      assert.equal(figure.poseTime, undefined, pose);
      assert.equal(figure.x, x, pose);
    }
  }
});

test('a figure put into posing with no pose or timer is given both and still times out', () => {
  const { IDLE, POSING } = Crowd.STATES;
  // The lowest, middle and highest rng values
  for (const value of [0, 0.5, 0.999999]) {
    const crowd = Crowd.createCrowd({ rng: () => value });
    crowd.timeToNextWave = 1e6;
    const figure = Crowd.spawn(crowd, { x: -1.2, state: POSING });
    figure.restTime = 1e6;

    Crowd.update(crowd, STEP);
    assert.ok(SETTINGS.POSES.includes(figure.pose), 'unknown pose: ' + figure.pose);

    for (let i = 1; figure.state === POSING; i++) {
      assert.ok(i * STEP <= SETTINGS.POSE_DURATION_MAX_SEC + STEP, 'stuck posing, rng ' + value);
      Crowd.update(crowd, STEP);
    }
    assert.equal(figure.state, IDLE);
    assert.equal(figure.pose, undefined);
  }
});

test('a pose held during a hangout times out before the hangout ends', () => {
  const { IDLE, HANGING_OUT } = Crowd.STATES;
  withCrowdConfig({
    HANGOUT_CHANCE: 1,
    HANGOUT_MIDDLE_CHANCE: 0,
    HANGOUT_WAIT_MIN_SEC: 0.2,
    HANGOUT_WAIT_MAX_SEC: 0.2,
    HANGOUT_STAY_MIN_SEC: 10,
    HANGOUT_STAY_MAX_SEC: 10,
    // No poses while idle, so that the hangout starts undisturbed
    POSE_WAIT_MIN_SEC: 1e6,
    POSE_WAIT_MAX_SEC: 1e6,
    POSE_CHANCE: 1,
    POSE_DURATION_MIN_SEC: 1.5,
    POSE_DURATION_MAX_SEC: 1.5
  }, () => {
    const crowd = Crowd.createCrowd({ rng: seeded(5) });
    crowd.timeToNextWave = 1e6;
    const figure = Crowd.spawn(crowd, { x: -1.2, direction: 1, state: IDLE });
    figure.restTime = 1e6;

    for (let i = 0; !figure.pose; i++) {
      assert.ok(i * STEP < 20, 'never posed in a hangout');
      Crowd.update(crowd, STEP);
    }
    assert.equal(figure.state, HANGING_OUT);
    assert.equal(figure.hangout.phase, 'staying');

    Crowd.update(crowd, 1.4);
    assert.ok(figure.pose, 'dropped the pose early');
    Crowd.update(crowd, 0.2);
    assert.equal(figure.state, HANGING_OUT);
    assert.equal(figure.pose, undefined);
    assert.equal(figure.poseTime, undefined);

    // Small steps: one long one would also start the next hangout
    for (let i = 0; figure.state === HANGING_OUT; i++) {
      assert.ok(i * STEP < 10, 'hangout never ended');
      Crowd.update(crowd, STEP);
    }
    assert.equal(figure.state, IDLE);
    assert.equal(figure.hangout, undefined);
  });
});

test('over busy runs no pose, stop or hangout lasts forever', () => {
  const { ON_PLANK, HANGING_OUT, POSING } = Crowd.STATES;
  withCrowdConfig(BUSY, () => {
    const longestPose = Math.max(SETTINGS.POSE_DURATION_MAX_SEC, SETTINGS.LEAN_DURATION_MAX_SEC);
    // Seconds. A gatherer may have to wait for those nearer home to leave first
    const limits = {
      posing: longestPose,
      holding: longestPose,
      stopped: SETTINGS.PLANK_STAY_MAX_SEC,
      hanging: 150
    };
    const seen = { posing: 0, holding: 0, stopped: 0, hanging: 0 };

    for (const seed of [1, 2, 3, 4, 5]) {
      const streaks = new Map(); // figure id -> steps in a row, per kind
      const { crowd, members } = runBusy(seed, 600, (c, all, before, when) => {
        for (const figure of all) {
          const now = {
            posing: figure.state === POSING,
            holding: Boolean(figure.pose),
            stopped: figure.state === ON_PLANK,
            hanging: figure.state === HANGING_OUT
          };
          const streak = streaks.get(figure.id) || { posing: 0, holding: 0, stopped: 0, hanging: 0 };
          for (const kind of Object.keys(limits)) {
            streak[kind] = now[kind] ? streak[kind] + 1 : 0;
            seen[kind] += now[kind] ? 1 : 0;
            assert.ok(streak[kind] <= Math.ceil(limits[kind] / STEP) + 2,
              'figure ' + figure.id + ' stuck ' + kind + ', ' + when);
          }
          streaks.set(figure.id, streak);
        }
      });

      // With nothing new starting, everything under way finishes
      withCrowdConfig({ HANGOUT_CHANCE: 0, POSE_CHANCE: 0, LEAN_CHANCE: 0 }, () => {
        for (let i = 0; i < Math.round(150 / STEP); i++) {
          Crowd.update(crowd, STEP, 0, BUSY_ITEMS);
        }
      });
      for (const figure of members) {
        const label = 'seed ' + seed + ' figure ' + figure.id;
        assert.notEqual(figure.state, POSING, label);
        assert.notEqual(figure.state, HANGING_OUT, label);
        assert.equal(figure.pose, undefined, label);
        assert.equal(figure.lean, undefined, label);
        assert.equal(figure.hangout, undefined, label);
      }
    }

    for (const kind of Object.keys(seen)) {
      assert.ok(seen[kind] > 0, 'never seen: ' + kind);
    }
  });
});

// Only hops: no stops, leans, jumps, poses or hangouts
const HOPS_ONLY = {
  HOP_CHANCE: 1,
  LEAN_CHANCE: 0,
  JUMP_CHANCE: 0,
  PLANK_STOP_CHANCE: 0,
  POSE_CHANCE: 0,
  HANGOUT_CHANCE: 0
};

// A crosser about to set off, or a commuter just short of the item, heading that
// way; then steps until it takes off
function takeOff(state, direction, items) {
  const crowd = steadyCrowd();
  crowd.timeToNextWave = 1e6;
  const figure = state === Crowd.STATES.CROSSING
    ? ready(crowd, -direction, 1)
    : Crowd.spawn(crowd, { x: items[0].x - direction * 0.07, direction, state });

  for (let i = 0; !figure.hop; i++) {
    assert.ok(i * STEP < 40, 'never hopped: ' + state + ' ' + direction + ' item ' + items[0].x);
    Crowd.update(crowd, STEP, 0, items);
  }
  return { crowd, figure };
}

function assertOnPlank(figure, label) {
  assert.ok(figure.x >= SETTINGS.PLANK_LEFT_X && figure.x <= SETTINGS.PLANK_RIGHT_X,
    'off the plank at ' + figure.x + ': ' + label);
  assert.equal(figure.side, Crowd.SIDES.PLANK, label);
  assert.equal(figure.offBeam, false, label);
  assert.equal(figure.y, undefined, label);
}

test('a hop lands on a valid plank x, either way, near either end, even if the item goes', () => {
  const { CROSSING, LEAVING } = Crowd.STATES;
  const places = [Config.PHYSICS.DROP_MIN_X, -0.5, 0, 0.5, Config.PHYSICS.DROP_MAX_X];

  withCrowdConfig(HOPS_ONLY, () => {
    for (const state of [CROSSING, LEAVING]) {
      for (const direction of [-1, 1]) {
        for (const itemX of places) {
          for (const removed of [false, true]) {
            const label = [state, direction, itemX, removed].join(' ');
            let items = [{ id: 1, x: itemX, radius: SMALL }];
            const { crowd, figure } = takeOff(state, direction, items);
            const toX = figure.hop.toX;
            assert.ok(toX >= SETTINGS.PLANK_LEFT_X && toX <= SETTINGS.PLANK_RIGHT_X, label);
            assert.ok((toX - itemX) * direction >= SMALL, 'lands past the item: ' + label);
            if (removed) {
              items = [];
            }

            for (let i = 0; figure.hop; i++) {
              assert.ok(i * STEP < 5, 'never landed: ' + label);
              assertOnPlank(figure, label);
              assert.ok(figure.lift >= 0 && figure.lift <= SETTINGS.HOP_HEIGHT + 1e-9, label);
              Crowd.update(crowd, STEP, 0, items);
            }

            assertOnPlank(figure, label);
            assert.equal(figure.lift, undefined, label);
            assert.equal(figure.state, state, label);
            const past = (figure.x - toX) * direction;
            const stride = figure.speed * figure.speedJitter * STEP;
            assert.ok(past >= -1e-9 && past <= stride + 1e-9, 'landed ' + past + ' past: ' + label);
          }
        }
      }
    }
  });
});

test('one long step over the rest of a hop leaves no height behind', () => {
  const { CROSSING, LEAVING } = Crowd.STATES;
  withCrowdConfig(HOPS_ONLY, () => {
    for (const state of [CROSSING, LEAVING]) {
      for (const direction of [-1, 1]) {
        const items = [{ id: 1, x: 0, radius: SMALL }];
        const { crowd, figure } = takeOff(state, direction, items);
        const toX = figure.hop.toX;

        Crowd.update(crowd, 1.5, 0, items);
        assert.equal(figure.hop, undefined);
        assert.equal(figure.lift, undefined);
        assertOnPlank(figure, state + ' ' + direction);
        assert.ok((figure.x - toX) * direction >= 0);
      }
    }
  });
});

test('a crosser hops several small items in turn and still finishes its crossing', () => {
  const { IDLE, CROSSING } = Crowd.STATES;
  const items = [-0.5, 0, 0.5].map((x, i) => ({ id: i + 1, x, radius: SMALL }));

  withCrowdConfig(HOPS_ONLY, () => {
    for (const direction of [-1, 1]) {
      const { crowd, figure } = takeOff(CROSSING, direction, items);
      let hops = 1;
      for (let i = 0; figure.state !== IDLE; i++) {
        assert.ok(i * STEP < 40, 'never arrived');
        const was = figure.hop;
        Crowd.update(crowd, STEP, 0, items);
        hops += figure.hop && figure.hop !== was ? 1 : 0;
        if (was && !figure.hop) {
          assertOnPlank(figure, 'landing ' + hops);
        }
      }
      assert.equal(hops, items.length);
      assert.equal(figure.side, direction > 0 ? Crowd.SIDES.RIGHT : Crowd.SIDES.LEFT);
      near(figure.x, direction * OUTERMOST);
      assert.equal(figure.hop, undefined);
      assert.equal(figure.lift, undefined);
    }
  });
});
