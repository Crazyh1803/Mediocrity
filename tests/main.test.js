'use strict';

// Run from the project folder:  node tests/main.test.js
// Boots js/main.js in a vm context with a stub DOM. Renderer, input and HUD are
// not loaded; this covers only the game-loop wiring of the crowd.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

// Mulberry32: small seedable generator, as source text for the game context
const SEEDED_RANDOM = `(function (seed) {
  var a = seed >>> 0;
  Math.random = function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})`;

// seed (optional): replaces Math.random in the game with a seeded generator
function bootGame(seed) {
  // Accepts any canvas call; every method returns the same stub
  const ctx = new Proxy(function () {}, {
    get: (target, key) => (key === Symbol.toPrimitive ? () => 0 : ctx),
    set: () => true,
    apply: () => ctx
  });
  const canvas = () => ({ width: 0, height: 0, getContext: () => ctx });
  const gameCanvas = canvas();
  const frames = [];

  const context = vm.createContext({
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    addEventListener() {},
    requestAnimationFrame: (fn) => frames.push(fn),
    cancelAnimationFrame() {},
    document: {
      readyState: 'complete',
      addEventListener() {},
      getElementById: (id) => (id === 'game-canvas' ? gameCanvas : null),
      createElement: canvas
    }
  });
  context.window = context;
  if (seed !== undefined) {
    vm.runInContext(SEEDED_RANDOM + '(' + Number(seed) + ');', context);
  }

  for (const file of ['js/config.js', 'js/physics.js', 'js/crowd.js', 'js/main.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
  }

  const { app, Config, Physics, Crowd } = context.Mediocrity;
  let time = 0;
  function runFrames(count) {
    for (let i = 0; i < count; i++) {
      time += 1000 * Config.LOOP.FIXED_DT * 1.01;
      frames.shift()(time);
    }
  }

  return { app, state: app.state, Config, Physics, Crowd, runFrames };
}

test('the game starts with a crowd shared with the physics world', () => {
  const { state } = bootGame();
  assert.ok(state.crowd);
  assert.equal(state.physics.crowd, state.crowd.figures);
});

test('frames move the crowd and weigh it on the beam', () => {
  const { state, Crowd, runFrames } = bootGame();
  const figure = Crowd.spawn(state.crowd, { x: 0.2, direction: 1 });

  runFrames(11);

  assert.ok(figure.x > 0.2);
  assert.ok(Math.abs(state.physics.crowdTorque - figure.mass * figure.x) < 1e-9);
});

test('the game starts with a few residents on each end and commute waves on', () => {
  const { state, Config, Crowd } = bootGame();
  const count = Config.CROWD.SIZE_PER_SIDE;

  for (const side of [Crowd.SIDES.LEFT, Crowd.SIDES.RIGHT]) {
    assert.equal(state.crowd.figures.filter((f) => f.side === side).length, count);
  }
  assert.ok(state.crowd.figures.every((f) => f.state === Crowd.STATES.IDLE));
  assert.ok(Number.isFinite(state.crowd.timeToNextWave));
});

// Five minutes of the real game, with the player dropping items in balanced
// pairs. Returns what was seen, second by second.
function playFiveMinutes(seed) {
  const game = bootGame(seed);
  const { state, app, Config, Physics, Crowd } = game;
  const dt = Config.LOOP.FIXED_DT;
  const rng = state.crowd.rng; // The seeded Math.random

  const log = {
    centreArrivals: [], carries: [], setDowns: [], talkGaps: [], fewStill: [],
    stuck: [], maxFigures: 0, minFigures: Infinity, figureSeconds: 0,
    jumps: 0, hops: 0, leans: 0, passed: 0, settled: 0, softResets: 0,
    sawCarried: false, sawGrounded: false, longestCarryWait: 0
  };
  const lastChange = new Map(); // id -> { key, time }
  const seenIds = new Set();
  const steps = Math.round(300 / dt);
  let nextDrop = 3;
  let carryWait = 0; // How long a safe carry has been there for the taking

  for (let i = 1; i <= steps; i++) {
    const time = i * dt;
    if (time >= nextDrop && state.physics.mode === 'active') {
      const tier = rng() < 0.7 ? 'light' : 'medium';
      const x = 0.3 + rng() * 0.55;
      Physics.dropObject(state.physics, tier, -x);
      Physics.dropObject(state.physics, tier, x);
      nextDrop += 15 + rng() * 10;
    }

    const before = new Map(state.crowd.figures.map((f) => [f.id, f.state]));
    const visits = state.crowd.stats.centreVisits;
    const carries = state.crowd.stats.carries;
    app.stepOnce();
    const crowd = state.crowd;

    if (crowd.stats.centreVisits > visits) log.centreArrivals.push(time);
    if (crowd.stats.carries > carries) log.carries.push(time);
    if (state.physics.stepEvents.some((e) => e.type === 'set_down')) log.setDowns.push(time);
    if (state.physics.stepEvents.some((e) => e.type === 'soft_reset_start')) log.softResets++;
    log.sawCarried = log.sawCarried || state.physics.objects.some((o) => o.state === 'carried');
    log.sawGrounded = log.sawGrounded || state.physics.groundObjects.length > 0;
    log.maxFigures = Math.max(log.maxFigures, crowd.figures.length);
    if (time > 60) {
      log.minFigures = Math.min(log.minFigures, crowd.figures.length);
      log.figureSeconds += crowd.figures.length * dt;
    }

    const lying = state.physics.objects.filter((o) => o.state === 'resting')
      .map((o) => ({ id: o.id, x: o.x, radius: o.radiusNorm, mass: o.mass }));
    carryWait = Crowd.hasCarryOption(crowd, lying) ? carryWait + dt : 0;
    log.longestCarryWait = Math.max(log.longestCarryWait, carryWait);

    for (const f of crowd.figures) {
      const was = before.get(f.id);
      if (was !== undefined && was !== f.state) {
        if (f.state === 'jumping') log.jumps++;
        if (f.state === 'posing' && f.lean) log.leans++;
        if (was === 'leaving' && f.state !== 'leaving') log.settled++;
      }
      if (f.lift > 0 && !f.counted) {
        f.counted = true;
        log.hops++;
      }
      if (!f.lift) delete f.counted;
      seenIds.add(f.id);
      const key = f.state + ':' + f.x.toFixed(3) + ':' + (f.talk ? f.talk.speaking : '');
      const last = lastChange.get(f.id);
      if (!last || last.key !== key) {
        lastChange.set(f.id, { key, time });
      } else if (time - last.time > 60 && !log.stuck.includes(f.id)) {
        log.stuck.push(f.id);
      }
    }
    log.passed = seenIds.size - crowd.figures.length;

    if (time > 30) {
      if (Crowd.getTalkingGroups(crowd).length === 0) log.talkGaps.push(time);
      if (Crowd.countStill(crowd) < 3) log.fewStill.push(time);
    }
  }
  return { log, game };
}

// No minute (after the first half) without one of these
function maxGap(times, from, to) {
  let last = from;
  let gap = 0;
  for (const t of times.concat([to])) {
    gap = Math.max(gap, t - last);
    last = t;
  }
  return gap;
}

for (const seed of [1, 2, 3]) {
  test('five minutes of play: residents talk, visit the centre and carry items (seed ' + seed + ')', () => {
    const { log, game } = playFiveMinutes(seed);
    const { state, Config } = game;
    const average = log.figureSeconds / 240;
    const summary = JSON.stringify({
      centre: log.centreArrivals.length, centreGap: maxGap(log.centreArrivals, 0, 300),
      carries: log.carries.length, setDowns: log.setDowns.length, carryWait: log.longestCarryWait,
      talkGaps: log.talkGaps.slice(0, 3), fewStill: log.fewStill.slice(0, 3), stuck: log.stuck,
      max: log.maxFigures, min: log.minFigures, average, jumps: log.jumps, hops: log.hops,
      leans: log.leans, passed: log.passed, settled: log.settled, softResets: log.softResets
    });

    // The crowd nudges the beam but never tips it
    assert.equal(log.softResets, 0, summary);
    // Talking and staying put, at every moment after the first 30 s
    assert.deepEqual(log.talkGaps, [], summary);
    assert.deepEqual(log.fewStill, [], summary);
    // A centre visit about every minute
    assert.ok(maxGap(log.centreArrivals, 0, 300) <= 60, summary);
    // A carry whenever an item can be carried safely, within a minute, and
    // some carries over the five minutes
    assert.ok(log.longestCarryWait <= 60, summary);
    assert.ok(log.carries.length >= 3, summary);
    assert.ok(log.setDowns.length >= log.carries.length - 1, summary);
    assert.ok(log.sawCarried && log.sawGrounded, summary);
    // About 8-10 figures once the waves have come, and arrivals settle
    assert.ok(log.maxFigures <= Config.CROWD.MAX_FIGURES, summary);
    assert.ok(log.minFigures >= 7 && average >= 8, summary);
    assert.ok(log.settled > 0, summary);
    // Nobody stuck: every figure moves or changes what it does within a minute
    assert.deepEqual(log.stuck, [], summary);
    // Everyone stays in the scene's bounds
    for (const f of state.crowd.figures) {
      assert.ok(Math.abs(f.x) <= 1.4, summary);
    }
  });
}

test('over five minutes commuters pass through, jumping, hopping and leaning all happen', () => {
  const totals = { jumps: 0, hops: 0, leans: 0, passed: 0 };
  for (const seed of [1, 2, 3]) {
    const { log } = playFiveMinutes(seed);
    for (const key of Object.keys(totals)) totals[key] += log[key];
  }
  for (const key of Object.keys(totals)) {
    assert.ok(totals[key] > 0, JSON.stringify(totals));
  }
});

test('the crowd holds still while the game is paused', () => {
  const { state, Crowd, runFrames } = bootGame();
  const figure = Crowd.spawn(state.crowd, { x: 0.2, direction: 1 });
  const timer = state.crowd.timeToNextWave;
  state.paused = true;

  runFrames(30);

  assert.equal(figure.x, 0.2);
  assert.equal(state.crowd.timeToNextWave, timer);
});

test('restart empties the beam and starts a fresh crowd', () => {
  const { state, app, Config, Physics, Crowd } = bootGame();
  const before = state.crowd;
  Crowd.spawn(before, { x: 0.2 });
  before.pending.push({ delay: 1, direction: 1 });
  Physics.placeObject(state.physics, 'light', -0.3);

  app.restart();

  assert.notEqual(state.crowd, before);
  assert.equal(state.crowd.figures.length, 2 * Config.CROWD.SIZE_PER_SIDE);
  assert.ok(state.crowd.figures.every((f) => f.offBeam));
  assert.equal(state.crowd.pending.length, 0);
  assert.equal(state.physics.objects.length, 0);
  assert.equal(state.physics.crowd, state.crowd.figures);
});

test('a soft reset leaves figures off the plank in the scene, and jumps still land', () => {
  const { state, app, Config, Physics, Crowd } = bootGame();
  state.crowd.figures.length = 0; // Only the figures placed here
  const grounded = Crowd.spawn(state.crowd, { x: -1.2, state: 'standing' });
  const jumper = Crowd.spawn(state.crowd, { x: 1, state: 'jumping' });
  jumper.jump = {
    arc: Physics.createJumpArc(1, 0, 1.32, Config.PHYSICS.GROUND_Y, 0.7, Config.PHYSICS),
    elapsed: 0,
    landState: 'standing'
  };
  const walker = Crowd.spawn(state.crowd, { x: 0.4 });
  Physics.triggerSoftReset(state.physics, 1);

  for (let i = 0; i < 3000 && state.physics.mode === 'soft_reset'; i++) {
    app.stepOnce();
  }

  assert.equal(state.physics.mode, 'active');
  const ids = Array.from(state.crowd.figures, (f) => f.id);
  // Nobody is added back: commute waves make up for those who slid off
  assert.deepEqual(ids, [grounded.id, jumper.id]);
  assert.equal(state.physics.crowd, state.crowd.figures);
  assert.equal(grounded.x, -1.2);
  assert.equal(grounded.state, 'standing');
  assert.equal(jumper.state, 'standing');
  assert.equal(jumper.y, Config.PHYSICS.GROUND_Y);
  assert.ok(state.crowd.nextId > walker.id);
});

test('the crowd gets only the resting items, as plain beam-unit data', () => {
  const { state, app, Config, Physics, Crowd } = bootGame();
  const resting = Physics.placeObject(state.physics, 'light', -0.3);
  Physics.dropObject(state.physics, 'heavy', 0.5); // Still falling
  const update = Crowd.update;
  let seen = null;
  Crowd.update = (crowd, dt, theta, objects) => {
    seen = objects;
    return update(crowd, dt, theta, objects);
  };

  app.stepOnce();

  assert.deepEqual(Array.from(seen, (o) => ({ ...o })), [{
    id: resting.id, x: -0.3, radius: Config.WEIGHT_TIERS.light.radiusNorm, mass: Config.WEIGHT_TIERS.light.mass
  }]);
});

test('a commuter in the game hops over a small item', () => {
  const { state, app, Config, Physics, Crowd } = bootGame();
  Config.CROWD.HOP_CHANCE = 1;
  Physics.placeObject(state.physics, 'light', 0.3);
  const figure = Crowd.spawn(state.crowd, { x: 0.2, direction: 1, state: 'leaving' });

  let hopped = false;
  for (let i = 0; i < 200; i++) {
    app.stepOnce();
    hopped = hopped || figure.lift > 0;
  }

  assert.ok(hopped);
  assert.equal(figure.lift, undefined);
});

test('a soft reset clears the plank and keeps the same crowd, residents and all', () => {
  const { state, app, Config, Physics, Crowd } = bootGame(5);
  const before = state.crowd;
  // One resident is out on the plank
  const member = before.figures[0];
  Object.assign(member, { x: 0.4, side: Crowd.SIDES.PLANK, offBeam: false });
  before.pending.push({ delay: 0.1, direction: 1 });
  Physics.triggerSoftReset(state.physics, 1);

  app.stepOnce();
  assert.equal(before.pending.length, 0);

  for (let i = 0; i < 3000 && state.physics.mode === 'soft_reset'; i++) {
    app.stepOnce();
    assert.ok(before.figures.every((f) => f.offBeam || f.state === 'sliding'));
  }

  assert.equal(state.physics.mode, 'active');
  assert.equal(state.crowd, before);
  assert.equal(state.crowd.figures.length, 2 * Config.CROWD.SIZE_PER_SIDE - 1);
  assert.ok(!state.crowd.figures.includes(member));
  assert.ok(state.crowd.figures.every((f) => f.offBeam));
  assert.equal(state.physics.crowd, state.crowd.figures);

  // Play carries on with those left, and waves bring newcomers
  for (let i = 0; i < Math.round(40 / Config.LOOP.FIXED_DT); i++) {
    app.stepOnce();
  }
  assert.ok(state.crowd.figures.length > 2 * Config.CROWD.SIZE_PER_SIDE - 1);
});

// Runs the game until a resident picks an item up; returns the item and carrier
function untilPickedUp(game) {
  const { state, app, Config } = game;
  state.crowd.sinceCarry = 1000; // Overdue, so the next free resident goes
  for (let i = 0; i < Math.round(60 / Config.LOOP.FIXED_DT); i++) {
    app.stepOnce();
    const item = state.physics.objects.find((o) => o.state === 'carried');
    if (item) {
      return { item, carrier: state.crowd.figures.find((f) => f.id === item.carrierId) };
    }
  }
  return {};
}

test('a resident carries an item to the far end, its weight moving with it, and sets it down', () => {
  const game = bootGame(11);
  const { state, app, Config, Physics } = game;
  Physics.placeObject(state.physics, 'light', -0.6);
  Physics.placeObject(state.physics, 'light', 0.6);

  const { item, carrier } = untilPickedUp(game);
  assert.ok(item && carrier, 'nobody picked an item up');
  assert.ok(carrier.carry && carrier.carry.objectId === item.id);
  const startX = item.x;
  const toRight = startX > 0; // Taken on toward the end beyond it

  let wasOffBeam = false;
  for (let i = 0; i < Math.round(60 / Config.LOOP.FIXED_DT) && item.state === 'carried'; i++) {
    app.stepOnce();
    if (item.state !== 'carried') {
      break;
    }
    if (carrier.offBeam) {
      wasOffBeam = true;
      assert.ok(item.offBeam);
    } else {
      // The item weighs on the beam where its carrier is
      assert.equal(item.x, carrier.x);
      const torque = Physics.computeTorque(state.physics);
      const expected = state.physics.objects.reduce((sum, o) =>
        sum + (o.state === 'resting' || (o.state === 'carried' && !o.offBeam) ? o.mass * o.x : 0), 0);
      assert.ok(Math.abs(torque.objectTorque - expected) < 1e-9);
    }
    assert.ok(Math.abs(state.physics.theta) < Config.PHYSICS.TIPPING_POINT_RAD);
  }

  assert.equal(item.state, 'grounded');
  assert.ok(wasOffBeam);
  assert.ok(!state.physics.objects.includes(item));
  assert.ok(state.physics.groundObjects.includes(item));
  assert.equal(Math.sign(item.x), toRight ? 1 : -1);
  assert.ok(Math.abs(item.x) > Config.CROWD.PLANK_RIGHT_X);
  assert.equal(carrier.carry, undefined);

  // It fades, then is gone, after about 10 seconds
  for (let i = 0; i < Math.round(9 / Config.LOOP.FIXED_DT); i++) {
    app.stepOnce();
  }
  assert.ok(state.physics.groundObjects.includes(item));
  for (let i = 0; i < Math.round(1.5 / Config.LOOP.FIXED_DT); i++) {
    app.stepOnce();
  }
  assert.ok(item.alpha < 1);
  for (let i = 0; i < Math.round(1 / Config.LOOP.FIXED_DT); i++) {
    app.stepOnce();
  }
  assert.ok(!state.physics.groundObjects.includes(item));
});

test('nobody picks up an item that would tip the beam on the way', () => {
  const game = bootGame(12);
  const { state, app, Config, Physics } = game;
  // One light item, nothing to balance it: taking it to the end would tip the beam
  Physics.placeObject(state.physics, 'light', 0.5);
  const { item } = untilPickedUp(game);
  assert.equal(item, undefined);
  assert.equal(state.physics.objects[0].state, 'resting');
  assert.equal(state.physics.softResetCount, 0);
});

test('a soft reset drops a carried item', () => {
  const game = bootGame(13);
  const { state, app, Config, Physics } = game;
  Physics.placeObject(state.physics, 'light', -0.6);
  Physics.placeObject(state.physics, 'light', 0.6);
  const { item, carrier } = untilPickedUp(game);
  assert.ok(item && carrier, 'nobody picked an item up');
  assert.ok(!carrier.offBeam);

  Physics.triggerSoftReset(state.physics, 1);
  assert.equal(item.state, 'sliding');
  assert.equal(item.carrierId, undefined);
  for (let i = 0; i < 3000 && state.physics.mode === 'soft_reset'; i++) {
    app.stepOnce();
  }
  assert.equal(state.physics.mode, 'active');
  assert.ok(!state.physics.objects.includes(item));
  assert.ok(!state.crowd.figures.includes(carrier));
  app.stepOnce(); // The crowd carries on without them
  assert.ok(state.crowd.figures.every((f) => !f.carry));
});
