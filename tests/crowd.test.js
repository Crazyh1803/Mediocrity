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
const { IDLE, WALKING, STROLLING, ON_PLANK, POSING, TALKING, JUMPING, STANDING, LEAVING } = Crowd.STATES;
const SETTINGS = Config.CROWD;
const STEP = Config.LOOP.FIXED_DT;
const SPACING = SETTINGS.MIN_SPACING;
const SMALL = Config.WEIGHT_TIERS.light.radiusNorm;
const LARGE = Config.WEIGHT_TIERS.medium.radiusNorm;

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
function steadyCrowd(options) {
  return Crowd.createCrowd({ rng: () => 0.5, ...options });
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' != ' + expected);
}

// Runs fn with some Config.CROWD values replaced, then restores them
function withCrowdConfig(overrides, fn) {
  const saved = {};
  for (const key of Object.keys(overrides)) {
    saved[key] = SETTINGS[key];
    SETTINGS[key] = overrides[key];
  }
  try {
    return fn();
  } finally {
    Object.assign(SETTINGS, saved);
  }
}

// Steps the crowd for up to `seconds`, until done() is true; returns the time taken
function runUntil(crowd, seconds, done, theta = 0, objects = []) {
  for (let i = 1; i <= Math.round(seconds / STEP); i++) {
    Crowd.update(crowd, STEP, theta, objects);
    if (done()) {
      return i * STEP;
    }
  }
  return Infinity;
}

function item(id, x, tier = 'light') {
  const t = Config.WEIGHT_TIERS[tier];
  return { id, x, radius: t.radiusNorm, mass: t.mass };
}

// -----------------------------------------------------------------------------
// Figures and walking
// -----------------------------------------------------------------------------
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
  assert.equal(figure.side, Crowd.SIDES.PLANK);
});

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

test('figures walk past each other on the plank', () => {
  const crowd = steadyCrowd({ waves: false });
  const east = Crowd.spawn(crowd, { x: -0.3, state: STROLLING });
  const west = Crowd.spawn(crowd, { x: 0.3, state: STROLLING });
  Object.assign(east, { targetX: 0.3, plan: { kind: 'stroll' } });
  Object.assign(west, { targetX: -0.3, plan: { kind: 'stroll' } });

  for (let i = 0; i < Math.round(3.5 / STEP); i++) {
    const before = [east.x, west.x];
    Crowd.update(crowd, STEP);
    assert.ok(east.x > before[0] && west.x < before[1], 'nobody waits for the other');
  }
  assert.ok(east.x > west.x, 'they have passed');
});

// -----------------------------------------------------------------------------
// Weight
// -----------------------------------------------------------------------------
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

test('every state but jumping weighs on the plank, in both mass readouts', () => {
  for (const [state, weight] of [[IDLE, 1], [STROLLING, 1], [ON_PLANK, 1], [TALKING, 1], [POSING, 1], [JUMPING, 0]]) {
    const crowd = steadyCrowd();
    Crowd.spawn(crowd, { x: 0.5, state });
    const world = Physics.createWorld(Config);
    world.crowd = crowd.figures;

    near(Crowd.getTotalMass(crowd), weight * SETTINGS.SILHOUETTE_MASS);
    near(Physics.computeTorque(world).totalMass, weight * SETTINGS.SILHOUETTE_MASS);
  }
});

test('a silhouette weighs about 0.15 and tilts the beam toward it', () => {
  assert.ok(Math.abs(SETTINGS.SILHOUETTE_MASS - 0.15) < 0.03);
  for (const side of [-1, 1]) {
    const world = Physics.createWorld(Config);
    const crowd = steadyCrowd();
    Crowd.spawn(crowd, { x: 0.9 * side, state: STANDING });
    near(Physics.computeTorque(world, crowd).centerOfGravity, 0.9 * side);
    Physics.step(world, STEP, crowd);
    near(world.crowdTorque, SETTINGS.SILHOUETTE_MASS * 0.9 * side);
    assert.ok(world.theta * side > 0);
  }
});

test('a full crowd crammed near one end nudges the beam without tipping it', () => {
  const crowd = steadyCrowd({ waves: false });
  for (let i = 0; i < SETTINGS.MAX_FIGURES; i++) {
    Crowd.spawn(crowd, { x: 0.9, state: STANDING });
  }
  const world = Physics.createWorld(Config);
  world.crowd = crowd.figures;
  for (let i = 0; i < Math.round(60 / STEP); i++) {
    Physics.step(world, STEP);
  }
  assert.equal(world.softResetCount, 0);
  assert.ok(world.theta > Config.PHYSICS.GOLDEN_MEAN_RAD, 'the beam feels the crowd');
  assert.ok(world.theta < Config.PHYSICS.TIPPING_POINT_RAD);
});

// -----------------------------------------------------------------------------
// Residents
// -----------------------------------------------------------------------------
test('populateSides places a few idle residents on ground spots on both ends', () => {
  const crowd = Crowd.populateSides(steadyCrowd());
  assert.equal(crowd.figures.length, 2 * SETTINGS.SIZE_PER_SIDE);
  assert.ok(SETTINGS.SIZE_PER_SIDE >= 2 && 2 * SETTINGS.SIZE_PER_SIDE < SETTINGS.MAX_FIGURES);

  for (const [side, direction, edge] of [['left', 1, -1], ['right', -1, 1]]) {
    const members = crowd.figures.filter((f) => f.side === side);
    assert.equal(members.length, SETTINGS.SIZE_PER_SIDE);
    assert.equal(new Set(members.map((f) => f.x)).size, SETTINGS.SIZE_PER_SIDE);
    for (const f of members) {
      assert.equal(f.state, IDLE);
      assert.equal(f.direction, direction);
      const spot = Math.abs(f.x - edge) / SPACING;
      assert.ok(Math.abs(spot - Math.round(spot)) < 1e-9 && spot >= 1 && spot <= SETTINGS.GROUND_SPOTS);
    }
  }
  assert.equal(Crowd.getTotalMass(crowd), 0);
});

test('residents start talking in a group: facing each other, one speaker at a time, taking turns', () => {
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(3), waves: false }));
  runUntil(crowd, 5, () => false);
  const groups = Crowd.getTalkingGroups(crowd);
  assert.ok(groups.length >= 1);

  const group = groups[0];
  const members = () => group.members.map((id) => crowd.figures.find((f) => f.id === id));
  assert.ok(members().length >= SETTINGS.TALK_SIZE_MIN && members().length <= SETTINGS.TALK_SIZE_MAX);
  const middle = members().reduce((sum, f) => sum + f.x, 0) / members().length;
  for (const f of members()) {
    assert.equal(f.state, TALKING);
    assert.equal(f.side, members()[0].side);
    assert.ok(Math.abs(f.x - members()[0].x) <= 3 * SPACING + 1e-9, 'close together');
    if (Math.abs(f.x - middle) > 1e-9) {
      assert.equal(f.direction, Math.sign(middle - f.x), 'faces the others');
    }
  }

  // A turn lasts at most TALK_TURN_MAX_SEC; the group has longer than that left
  assert.ok(group.timeLeft > SETTINGS.TALK_TURN_MAX_SEC + 0.5);
  const speakers = new Set();
  for (let i = 0; i < Math.round((SETTINGS.TALK_TURN_MAX_SEC + 0.5) / STEP); i++) {
    Crowd.update(crowd, STEP);
    const speaking = members().filter((f) => f.talk && f.talk.speaking);
    assert.equal(speaking.length, 1);
    speakers.add(speaking[0].id);
  }
  assert.ok(speakers.size >= 2, 'the turn passes');
});

test('a group whose time is up talks on until another group talks, or for at most the overtime', () => {
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(4), waves: false }));
  runUntil(crowd, 5, () => Crowd.getTalkingGroups(crowd).length > 0);
  const [group] = Crowd.getTalkingGroups(crowd);
  // Nobody else free to talk
  for (const f of crowd.figures) {
    if (!group.members.includes(f.id)) {
      Object.assign(f, { state: STANDING });
    }
  }
  group.timeLeft = 0;

  runUntil(crowd, SETTINGS.TALK_OVERTIME_MAX_SEC - 1, () => false);
  assert.ok(crowd.groups.includes(group), 'still talking');
  runUntil(crowd, 2, () => false);
  assert.ok(!crowd.groups.includes(group), 'ended when overdue');
  // Its members, now free, start a new conversation straight away
  assert.equal(Crowd.getTalkingGroups(crowd).length, 1);
});

test('a resident visits the plank centre, stays, then walks on to either end', () => {
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(5), waves: false }));
  crowd.sinceCentre = 1000; // Overdue
  Crowd.update(crowd, STEP);
  const visitor = crowd.figures.find((f) => f.plan && f.plan.kind === 'centre');
  assert.ok(visitor, 'nobody set off');
  assert.ok(Math.abs(visitor.targetX) <= SETTINGS.CENTRE_RANGE);

  assert.ok(runUntil(crowd, 30, () => visitor.state !== STROLLING) < 30);
  assert.ok(crowd.stats.centreVisits >= 1);
  assert.equal(visitor.side, Crowd.SIDES.PLANK);
  assert.ok([ON_PLANK, POSING, TALKING].includes(visitor.state));

  // Stay, maybe a talk there, then the walk to an end
  const back = runUntil(crowd, 90, () => visitor.side !== Crowd.SIDES.PLANK &&
    ![STROLLING, JUMPING].includes(visitor.state));
  assert.ok(back < 90, 'never left the plank');
  assert.ok(Math.abs(visitor.x) > 1);
});

test('a centre visitor may come to lean on a large item, until the item goes', () => {
  withCrowdConfig({ CENTRE_LEAN_CHANCE: 1, LEAN_CHANCE: 1 }, () => {
    const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(6), waves: false }));
    const objects = [item(5, 0.2, 'medium')];
    crowd.sinceCentre = 1000;
    let leaner = null;
    runUntil(crowd, 30, () => {
      leaner = crowd.figures.find((f) => f.state === POSING && f.lean);
      return Boolean(leaner);
    }, 0, objects);
    assert.ok(leaner, 'nobody leaned');
    assert.equal(leaner.pose, SETTINGS.LEAN_POSE);
    assert.equal(leaner.lean.objectId, 5);
    assert.equal(leaner.direction, Math.sign(0.2 - leaner.x));
    assert.ok(Math.abs(Math.abs(0.2 - leaner.x) - LARGE) <= SETTINGS.LEAN_REACH + 1e-9);

    objects.length = 0; // The item goes
    Crowd.update(crowd, STEP, 0, objects);
    assert.equal(leaner.state, ON_PLANK);
    assert.equal(leaner.lean, undefined);
  });
});

test('every pose is held for its time, then the resident is idle again', () => {
  for (const pose of SETTINGS.POSES) {
    const crowd = steadyCrowd({ waves: false });
    const figure = Crowd.spawn(crowd, { x: 1.2, state: POSING });
    figure.pose = pose;
    figure.poseTime = 2;
    const took = runUntil(crowd, 5, () => figure.state !== POSING);
    assert.ok(Math.abs(took - 2) <= 2 * STEP, pose + ' took ' + took);
    assert.equal(figure.state, IDLE);
    assert.equal(figure.pose, undefined);
  }

  // A figure put into posing with neither is given both
  const crowd = steadyCrowd({ waves: false });
  const figure = Crowd.spawn(crowd, { x: 1.2, state: POSING });
  Crowd.update(crowd, STEP);
  assert.ok(SETTINGS.POSES.includes(figure.pose));
  assert.ok(runUntil(crowd, SETTINGS.POSE_DURATION_MAX_SEC + 1, () => figure.state !== POSING) < Infinity);
});

// -----------------------------------------------------------------------------
// Commuters
// -----------------------------------------------------------------------------

// Steps the crowd and records every figure as it first appears, then takes it
// away so that every wave has room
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

test('commute waves of 2-3 walk out from the centre together toward one end', () => {
  const crowd = Crowd.createCrowd({ rng: seeded(11) });
  const waves = groupWaves(runWaves(crowd, 600));
  waves.pop(); // The run may cut the final wave short
  assert.ok(waves.length > 30);

  const first = waves[0][0].time;
  assert.ok(first >= SETTINGS.WAVE_INTERVAL_MIN_SEC - STEP);
  assert.ok(first <= SETTINGS.WAVE_INTERVAL_MAX_SEC + STEP);

  waves.forEach((wave, index) => {
    assert.ok(wave.length >= SETTINGS.WAVE_SIZE_MIN && wave.length <= SETTINGS.WAVE_SIZE_MAX);
    assert.equal(new Set(wave.map((f) => f.direction)).size, 1, 'one end per wave');
    wave.forEach((figure, i) => {
      assert.equal(figure.x, SETTINGS.SPAWN_X);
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
});

test('one long step starts at most one wave', () => {
  const crowd = steadyCrowd();
  Crowd.update(crowd, 1000);
  assert.equal(crowd.figures.length, 1);
  assert.ok(crowd.figures.length + crowd.pending.length <= SETTINGS.WAVE_SIZE_MAX);
  assert.ok(crowd.timeToNextWave >= SETTINGS.WAVE_INTERVAL_MIN_SEC);
});

test('new commuters only come when there is room', () => {
  const crowd = steadyCrowd();
  for (let i = 0; i < SETTINGS.MAX_FIGURES; i++) {
    Crowd.spawn(crowd, { x: 1.2, state: STANDING });
  }
  runUntil(crowd, 60, () => false);
  assert.equal(crowd.figures.length, SETTINGS.MAX_FIGURES);
  assert.equal(crowd.pending.length, 0);

  crowd.figures.splice(0, 1);
  const lastId = crowd.nextId - 1;
  runUntil(crowd, SETTINGS.WAVE_INTERVAL_MAX_SEC + 1, () => false);
  assert.equal(crowd.figures.length, SETTINGS.MAX_FIGURES);
  assert.ok(crowd.figures[crowd.figures.length - 1].id > lastId, 'a newcomer');
});

test('a wave heads for the higher end of a tilted beam', () => {
  for (const theta of [0.2, -0.2]) {
    const crowd = steadyCrowd();
    Crowd.update(crowd, SETTINGS.WAVE_INTERVAL_MAX_SEC + 1, theta);
    assert.equal(crowd.figures.length, 1);
    assert.equal(crowd.figures[0].direction, theta > 0 ? -1 : 1);
  }
});

test('a commuter steps down at its end and stays there as a resident', () => {
  withCrowdConfig({ JUMP_CHANCE: 0, PASS_THROUGH_CHANCE: 0 }, () => {
    for (const direction of [-1, 1]) {
      const crowd = steadyCrowd({ waves: false });
      const figure = Crowd.spawn(crowd, { x: 0.9 * direction, direction, state: LEAVING });
      runUntil(crowd, 5, () => false);
      assert.equal(figure.state, IDLE);
      assert.equal(figure.side, direction > 0 ? 'right' : 'left');
      assert.equal(figure.direction, -direction, 'faces the plank');
      assert.ok(crowd.figures.includes(figure));
      const spot = (Math.abs(figure.x) - 1) / SPACING;
      assert.ok(Math.abs(spot - Math.round(spot)) < 1e-9 && spot >= 1 && spot <= SETTINGS.GROUND_SPOTS);
    }
  });
});

test('a commuter may jump down at its end, landing as a resident on the ground', () => {
  withCrowdConfig({ JUMP_CHANCE: 1, PASS_THROUGH_CHANCE: 0 }, () => {
    const crowd = steadyCrowd({ waves: false });
    const figure = Crowd.spawn(crowd, { x: 0.95, direction: 1, state: LEAVING });
    let jumped = false;
    runUntil(crowd, 4, () => {
      jumped = jumped || figure.state === JUMPING;
      return false;
    }, 0.1);
    assert.ok(jumped);
    assert.equal(figure.state, IDLE);
    assert.equal(figure.y, Config.PHYSICS.GROUND_Y);
    assert.equal(figure.side, 'right');
  });
});

test('a passing commuter walks on past its end and leaves the scene', () => {
  withCrowdConfig({ PASS_THROUGH_CHANCE: 1 }, () => {
    const crowd = steadyCrowd({ waves: false });
    const figure = Crowd.spawn(crowd, { x: -0.95, direction: -1, state: LEAVING });
    let wentPast = false;
    const took = runUntil(crowd, 5, () => {
      wentPast = wentPast || figure.x < -1;
      return !crowd.figures.includes(figure);
    });
    assert.ok(wentPast && took < 5);
  });
});

// -----------------------------------------------------------------------------
// Carrying
// -----------------------------------------------------------------------------
test('a carry is only safe if the beam stays below the safe tilt all the way', () => {
  const crowd = steadyCrowd({ waves: false });
  const figure = Crowd.spawn(crowd, { x: -1.08, state: IDLE });
  const pickX = 0.6 - SMALL - SETTINGS.CARRY_REACH;
  const right = item(1, 0.6);

  assert.equal(Crowd.isCarrySafe(crowd, figure, right, [right, item(2, -0.6)], pickX, 1), true);
  // Nothing to balance it at the end of the plank
  assert.equal(Crowd.isCarrySafe(crowd, figure, right, [right], pickX, 1), false);
  // Taking it away would leave a heavy item tipping the beam
  assert.equal(Crowd.isCarrySafe(crowd, figure, right, [right, item(2, -0.6, 'heavy')], pickX, 1), false);
  // Unknown mass
  assert.equal(Crowd.isCarrySafe(crowd, figure, { id: 1, x: 0.6, radius: SMALL }, [], pickX, 1), false);
});

// Steps a crowd with items lying on the plank as main.js would: a picked-up
// item leaves the list. Returns the events seen.
function runCarry(crowd, objects, seconds) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    Crowd.update(crowd, STEP, 0, objects);
    for (const evt of crowd.events) {
      events.push({ ...evt, time: i * STEP });
      if (evt.type === 'pickup') {
        objects.splice(objects.findIndex((o) => o.id === evt.objectId), 1);
      }
    }
    const busy = crowd.figures.filter((f) => f.carry || (f.plan && f.plan.kind === 'fetch'));
    assert.ok(busy.length <= 1, 'one carry at a time');
    if (events.some((e) => e.type === 'setdown')) {
      break;
    }
  }
  return events;
}

test('a resident picks an item up, carries it to the far end and sets it down on the ground', () => {
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(8), waves: false }));
  const objects = [item(1, 0.6), item(2, -0.6)];
  crowd.sinceCarry = 1000; // Overdue
  const events = runCarry(crowd, objects, 90);

  const pickup = events.find((e) => e.type === 'pickup');
  const setdown = events.find((e) => e.type === 'setdown');
  assert.ok(pickup && setdown, JSON.stringify(events));
  assert.equal(setdown.objectId, pickup.objectId);
  assert.equal(crowd.stats.carries, 1);
  const carried = pickup.objectId === 1 ? 0.6 : -0.6;
  assert.equal(Math.sign(setdown.x), Math.sign(carried), 'on past the end beyond the item');
  assert.ok(Math.abs(setdown.x) > 1);

  const carrier = crowd.figures.find((f) => f.id === pickup.figureId);
  assert.equal(carrier.carry, undefined);
  assert.equal(carrier.state, IDLE);
  assert.equal(Math.sign(carrier.x), Math.sign(carried));
});

test('nobody carries an item that would tip the beam, and a fetch is called off if it turns unsafe', () => {
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(9), waves: false }));
  crowd.sinceCarry = 1000;
  assert.deepEqual(runCarry(crowd, [item(1, 0.5)], 30), []);

  const objects = [item(1, 0.6), item(2, -0.6)];
  crowd.sinceCarry = 1000;
  let fetcher = null;
  runUntil(crowd, 20, () => {
    fetcher = crowd.figures.find((f) => f.plan && f.plan.kind === 'fetch');
    return Boolean(fetcher);
  }, 0, objects);
  assert.ok(fetcher);
  // A heavy item lands on the half the carrier is heading for
  objects.push(item(3, 0.9 * Math.sign(fetcher.targetX), 'heavy'));
  const events = runCarry(crowd, objects, 30);
  assert.ok(!events.some((e) => e.type === 'pickup'));
  assert.equal(fetcher.carry, undefined);
  assert.ok(!(fetcher.plan && fetcher.plan.kind === 'fetch'));
});

test('dropCarry lets a carrier carry on without its item', () => {
  const crowd = steadyCrowd({ waves: false });
  const figure = Crowd.spawn(crowd, { x: 0.5, state: STROLLING });
  Object.assign(figure, { targetX: 1.2, plan: { kind: 'carry' }, carry: { objectId: 3 } });
  Crowd.dropCarry(crowd, figure.id);
  assert.equal(figure.carry, undefined);
  assert.equal(figure.plan.kind, 'cross');
  runUntil(crowd, 10, () => figure.state !== STROLLING);
  assert.ok(!crowd.events.some((e) => e.type === 'setdown'));
});

// -----------------------------------------------------------------------------
// Items: hops and jumps
// -----------------------------------------------------------------------------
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
      const crowd = steadyCrowd({ waves: false });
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
  for (const { chance, item: thing } of cases) {
    withCrowdConfig({ HOP_CHANCE: chance, LEAN_CHANCE: 1 }, () => {
      const crowd = steadyCrowd({ waves: false });
      const figure = Crowd.spawn(crowd, { x: thing.x - 0.2, direction: 1, state: LEAVING });
      for (let i = 0; i < Math.round(2.5 / STEP); i++) {
        Crowd.update(crowd, STEP, 0, [thing]);
        assert.equal(figure.hop, undefined);
        assert.equal(figure.lean, undefined);
      }
    });
  }
});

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
  assert.ok(Math.abs(at(arc.duration - 1e-6).y - Config.PHYSICS.GROUND_Y) < 1e-4, 'meets the ground');
  assert.equal(at(arc.duration + 1).x, -1.2);
  assert.equal(at(arc.duration + 1).y, Config.PHYSICS.GROUND_Y);
  assert.equal(at(arc.duration + 1).landed, true);
});

test('the ground lies below the plank ends at the tipping angle', () => {
  assert.ok(Config.PHYSICS.GROUND_Y < -Math.sin(Config.PHYSICS.TIPPING_POINT_RAD));
});

test('a resident leaving the plank with a jump takes off near the end and lands on its spot', () => {
  for (const side of [-1, 1]) {
    const crowd = steadyCrowd({ waves: false });
    const figure = Crowd.spawn(crowd, { x: 0.5 * side, state: STROLLING });
    Object.assign(figure, { targetX: 1.2 * side, plan: { kind: 'cross', jump: true } });
    runUntil(crowd, 10, () => figure.state === JUMPING);
    assert.ok(Math.abs(figure.jump.arc.fromX) >= 1 - SETTINGS.JUMP_TAKEOFF_DIST - 1e-9);
    runUntil(crowd, 3, () => figure.state !== JUMPING);
    assert.equal(figure.state, IDLE);
    near(figure.x, 1.2 * side);
    assert.equal(figure.y, Config.PHYSICS.GROUND_Y);
  }
});

// -----------------------------------------------------------------------------
// Long runs
// -----------------------------------------------------------------------------
for (const seed of [21, 22]) {
  test('over five minutes enough stay put, nobody gets stuck or overlaps on the ground (seed ' + seed + ')', () => {
    const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(seed) }));
    const rng = seeded(seed + 100);
    const objects = [];
    let nextId = 1;
    const lastChange = new Map();
    const passers = new Set();
    const seen = new Set();
    let nextDrop = 5;

    for (let i = 1; i <= Math.round(300 / STEP); i++) {
      const time = i * STEP;
      if (time >= nextDrop) {
        const x = 0.3 + rng() * 0.6;
        objects.push(item(nextId++, x), item(nextId++, -x));
        nextDrop += 20;
      }
      Crowd.update(crowd, STEP, 0, objects);
      for (const evt of crowd.events) {
        if (evt.type === 'pickup') {
          objects.splice(objects.findIndex((o) => o.id === evt.objectId), 1);
        }
      }

      assert.ok(Crowd.countStill(crowd) >= SETTINGS.MIN_STILL, 'too few staying put at ' + time);
      assert.ok(crowd.figures.length <= SETTINGS.MAX_FIGURES);
      const ids = new Set();
      for (const f of crowd.figures) {
        ids.add(f.id);
        seen.add(f.id);
        if (f.passThrough) passers.add(f.id);
        assert.ok(Math.abs(f.x) <= 1 + SETTINGS.GROUND_SPOTS * SPACING + 1e-9, 'out of bounds');
        const key = f.state + ':' + f.x.toFixed(3) + ':' + (f.talk ? f.talk.speaking : '');
        const last = lastChange.get(f.id);
        if (!last || last.key !== key) {
          lastChange.set(f.id, { key, time });
        } else {
          assert.ok(time - last.time <= 60, 'figure ' + f.id + ' stuck as ' + key);
        }
      }
      // Only passing commuters leave
      for (const id of seen) {
        assert.ok(ids.has(id) || passers.has(id), 'figure ' + id + ' vanished');
      }

      const still = crowd.figures.filter((f) => Crowd.isStill(f) && f.offBeam).map((f) => f.x).sort((a, b) => a - b);
      for (let j = 1; j < still.length; j++) {
        assert.ok(still[j] - still[j - 1] >= SPACING - 1e-9, 'residents overlap at ' + time);
      }
    }
    assert.ok(crowd.stats.talks > 3);
    assert.ok(crowd.stats.centreVisits >= 4);
    assert.ok(crowd.stats.carries >= 1);
  });
}
