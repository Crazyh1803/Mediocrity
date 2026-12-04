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
// options.difficulty (optional): Arcade difficulty (default Medium)
// options.scheduler: load js/scheduler.js too
// options.lean: keep the Arcade lean on. Off by default, since these tests
// check the crowd and the lean would tip the beam within minutes.
function bootGame(seed, options) {
  const opts = options || {};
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

  const scheduling = opts.scheduler ? ['js/scheduler.js'] : [];
  for (const file of ['js/config.js', 'js/physics.js', ...scheduling, 'js/crowd.js', 'js/main.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
  }

  const { app, Config, Physics, Crowd } = context.Mediocrity;
  app.startMode('arcade', opts.difficulty ? { difficulty: opts.difficulty } : undefined);
  if (!opts.lean) {
    app.state.physics.leanSeconds = 0;
  }
  let time = 0;
  function runFrames(count) {
    for (let i = 0; i < count; i++) {
      time += 1000 * Config.LOOP.FIXED_DT * 1.01;
      frames.shift()(time);
    }
  }

  return { app, state: app.state, Config, Physics, Crowd, runFrames };
}

function stepSeconds(game, seconds) {
  for (let i = 0; i < Math.round(seconds / game.Config.LOOP.FIXED_DT); i++) {
    game.app.stepOnce();
  }
}

test('the game starts with a crowd shared with the physics world', () => {
  const { state } = bootGame();
  assert.ok(state.crowd);
  assert.equal(state.physics.crowd, state.crowd.figures);
});

test('frames move the crowd and weigh it on the beam', () => {
  const { state, Crowd, runFrames } = bootGame();
  state.crowd.figures.length = 0; // Only the figure placed here
  const figure = Crowd.spawn(state.crowd, { x: 0.2, direction: 1 });

  runFrames(11);

  assert.ok(figure.x > 0.2);
  assert.ok(Math.abs(state.physics.crowdTorque - figure.mass * figure.x) < 1e-9);
});

test('the game starts with a few residents on each half of the plank and commute waves on', () => {
  const { state, Config, Crowd } = bootGame();
  const count = Config.CROWD.SIZE_PER_SIDE;

  assert.equal(state.crowd.figures.length, 2 * count);
  assert.equal(state.crowd.figures.filter((f) => f.x < 0).length, count);
  assert.ok(state.crowd.figures.every((f) => f.side === Crowd.SIDES.PLANK && !f.offBeam));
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
    talkGaps: [], fewStill: [], stuck: [], offPlank: [], useTimes: [], firstItem: null,
    maxFigures: 0, minFigures: Infinity, figureSeconds: 0, softResets: 0,
    sawCarried: false, removed: 0, hops: 0
  };
  const lastChange = new Map(); // id -> { key, time }
  const steps = Math.round(300 / dt);
  let nextDrop = 3;

  for (let i = 1; i <= steps; i++) {
    const time = i * dt;
    if (time >= nextDrop && state.physics.mode === 'active') {
      const roll = rng();
      const tier = roll < 0.5 ? 'light' : (roll < 0.8 ? 'medium' : 'heavy');
      const x = 0.25 + rng() * 0.6;
      Physics.dropObject(state.physics, tier, -x);
      Physics.dropObject(state.physics, tier, x);
      nextDrop += 18 + rng() * 12;
    }

    const uses = state.crowd.stats.uses;
    const objectsBefore = state.physics.objects.length;
    app.stepOnce();
    const crowd = state.crowd;

    if (log.firstItem === null && state.physics.objects.some((o) => o.state === 'resting')) log.firstItem = time;
    if (crowd.stats.uses > uses) log.useTimes.push(time);
    if (state.physics.stepEvents.some((e) => e.type === 'soft_reset_start')) log.softResets++;
    log.sawCarried = log.sawCarried || state.physics.objects.some((o) => o.state === 'carried');
    if (state.physics.objects.length < objectsBefore) log.removed += objectsBefore - state.physics.objects.length;
    log.maxFigures = Math.max(log.maxFigures, crowd.figures.length);
    if (time > 60) {
      log.minFigures = Math.min(log.minFigures, crowd.figures.length);
      log.figureSeconds += crowd.figures.length * dt;
    }

    for (const f of crowd.figures) {
      if (f.offBeam && f.state !== 'leaving' && f.state !== 'jumping' && !log.offPlank.includes(f.id)) {
        log.offPlank.push(f.id);
      }
      if (f.lift > 0 && !f.counted) {
        f.counted = true;
        log.hops++;
      }
      if (!f.lift) delete f.counted;
      const key = f.state + ':' + f.x.toFixed(3) + ':' + (f.talk ? f.talk.speaking : '');
      const last = lastChange.get(f.id);
      if (!last || last.key !== key) {
        lastChange.set(f.id, { key, time });
      } else if (time - last.time > 60 && !log.stuck.includes(f.id)) {
        log.stuck.push(f.id);
      }
    }

    if (time > 30) {
      if (Crowd.getTalkingGroups(crowd).length === 0) log.talkGaps.push(time);
      if (Crowd.countStill(crowd) < 3) log.fewStill.push(time);
    }
  }
  log.stats = state.crowd.stats;
  return { log, game };
}

// The longest stretch without one of these, from `from` to `to`
function maxGap(times, from, to) {
  let last = from;
  let gap = 0;
  for (const t of times.concat([to])) {
    gap = Math.max(gap, t - last);
    last = t;
  }
  return gap;
}

const RUNS = new Map();
function play(seed) {
  if (!RUNS.has(seed)) RUNS.set(seed, playFiveMinutes(seed));
  return RUNS.get(seed);
}

for (const seed of [1, 2, 3]) {
  test('five minutes of play: residents live on the plank and use the items (seed ' + seed + ')', () => {
    const { log, game } = play(seed);
    const { state, Config } = game;
    const average = log.figureSeconds / 240;
    const s = log.stats;
    const summary = JSON.stringify({
      useGap: maxGap(log.useTimes, log.firstItem, 300), uses: s.uses, useKinds: s.useKinds,
      carries: s.carries, removals: s.removals, removed: log.removed,
      talkGaps: log.talkGaps.slice(0, 3), fewStill: log.fewStill.slice(0, 3), stuck: log.stuck,
      offPlank: log.offPlank, max: log.maxFigures, min: log.minFigures, average,
      activities: s.activities, spars: s.spars, leaves: s.leaves, jumps: s.jumps, hops: log.hops,
      softResets: log.softResets
    });

    // The crowd nudges the beam but never tips it
    assert.equal(log.softResets, 0, summary);
    // Nobody hangs about off the plank: past an end, a figure is fading away
    assert.deepEqual(log.offPlank, [], summary);
    // Talking and staying put, at every moment after the first 30 s
    assert.deepEqual(log.talkGaps, [], summary);
    assert.deepEqual(log.fewStill, [], summary);
    // Someone uses an item at least once a minute once there are items
    assert.ok(log.firstItem !== null, summary);
    assert.ok(maxGap(log.useTimes, log.firstItem, 300) <= 60, summary);
    // Items are picked up, carried off and gone
    assert.ok(log.sawCarried, summary);
    assert.ok(s.carries >= 1 && s.removals >= 1 && log.removed >= 1, summary);
    // About 8-10 figures once the waves have come
    assert.ok(log.maxFigures <= Config.CROWD.MAX_FIGURES, summary);
    assert.ok(log.minFigures >= Config.CROWD.MIN_FIGURES && average >= 8, summary);
    // Nobody stuck: every figure moves or changes what it does within a minute
    assert.deepEqual(log.stuck, [], summary);
    // Everyone stays in the scene's bounds
    for (const f of state.crowd.figures) {
      assert.ok(Math.abs(f.x) <= 1 + Config.CROWD.DESPAWN_MARGIN + 1e-9, summary);
    }
  });
}

test('over five minutes all the activities and item uses happen', () => {
  const totals = { jumps: 0, leaves: 0, spars: 0, talks: 0, hops: 0 };
  const activities = {};
  const useKinds = {};
  for (const seed of [1, 2, 3]) {
    const { log } = play(seed);
    for (const key of Object.keys(totals)) totals[key] += key === 'hops' ? log.hops : log.stats[key];
    for (const [k, v] of Object.entries(log.stats.activities)) activities[k] = (activities[k] || 0) + v;
    for (const [k, v] of Object.entries(log.stats.useKinds)) useKinds[k] = (useKinds[k] || 0) + v;
  }
  const summary = JSON.stringify({ totals, activities, useKinds });
  for (const key of Object.keys(totals)) assert.ok(totals[key] > 0, summary);
  for (const name of ['act', 'pose']) assert.ok(activities[name] > 0, summary);
  for (const kind of ['lean', 'sit-on', 'read']) assert.ok(useKinds[kind] > 0, summary);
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

test('one scheduler lasts the session: a restart keeps what has been shown', () => {
  const game = bootGame(1, { scheduler: true });
  const { state, app } = game;
  const scheduler = state.crowd.scheduler;
  assert.ok(scheduler);
  stepSeconds(game, 60);
  const shown = Object.keys(scheduler.shown);
  assert.ok(scheduler.time > 0);

  app.restart();

  assert.equal(state.crowd.scheduler, scheduler);
  assert.deepEqual(Object.keys(scheduler.shown), shown);
});

test('restart empties the beam and starts a fresh crowd', () => {
  const { state, app, Config, Physics, Crowd } = bootGame();
  const before = state.crowd;
  Crowd.spawn(before, { x: 0.2 });
  before.pending.push({ delay: 1, pass: false });
  Physics.placeObject(state.physics, 'light', -0.3);

  app.restart();

  assert.notEqual(state.crowd, before);
  assert.equal(state.crowd.figures.length, 2 * Config.CROWD.SIZE_PER_SIDE);
  assert.ok(state.crowd.figures.every((f) => !f.offBeam));
  assert.equal(state.crowd.pending.length, 0);
  assert.equal(state.physics.objects.length, 0);
  assert.equal(state.physics.crowd, state.crowd.figures);
});

test('during a soft reset, figures on the plank slide off; jumpers and leavers fade away', () => {
  const { state, app, Config, Physics, Crowd } = bootGame();
  state.crowd.figures.length = 0; // Only the figures placed here
  const leaver = Crowd.spawn(state.crowd, { x: -1.02, direction: -1, state: 'leaving' });
  const jumper = Crowd.spawn(state.crowd, { x: 1, state: 'jumping' });
  jumper.jump = {
    arc: Physics.createJumpArc(1, 0, 1.2, Config.PHYSICS.GROUND_Y, 0.7, Config.PHYSICS),
    elapsed: 0
  };
  const walker = Crowd.spawn(state.crowd, { x: 0.4 });
  Physics.triggerSoftReset(state.physics, 1);

  app.stepOnce();
  assert.ok(leaver.x < -1.02, 'the leaver walks on');
  assert.ok(leaver.alpha < 1);

  for (let i = 0; i < 3000 && state.physics.mode === 'soft_reset'; i++) {
    app.stepOnce();
  }

  assert.equal(state.physics.mode, 'active');
  assert.ok(!state.crowd.figures.includes(leaver));
  assert.ok(!state.crowd.figures.includes(jumper));
  assert.ok(!state.crowd.figures.includes(walker));
  assert.equal(state.physics.crowd, state.crowd.figures);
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

test('a figure walking off the plank in the game hops over a small item', () => {
  const { state, app, Physics, Crowd } = bootGame();
  state.crowd.figures.length = 0;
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

test('a soft reset clears the plank and keeps the same crowd; waves bring newcomers', () => {
  const { state, app, Config, Physics } = bootGame(5);
  const before = state.crowd;
  before.pending.push({ delay: 0.1, pass: false });
  Physics.triggerSoftReset(state.physics, 1);

  app.stepOnce();
  assert.equal(before.pending.length, 0);

  for (let i = 0; i < 3000 && state.physics.mode === 'soft_reset'; i++) {
    app.stepOnce();
  }

  assert.equal(state.physics.mode, 'active');
  assert.equal(state.crowd, before);
  assert.equal(state.crowd.figures.length, 0, 'everyone on the plank slid off');
  assert.equal(state.physics.crowd, state.crowd.figures);

  stepSeconds({ app, Config }, 40);
  assert.ok(state.crowd.figures.length >= Config.CROWD.WAVE_SIZE_MIN);
  assert.ok(state.crowd.figures.every((f) => !f.offBeam || f.state === 'leaving' || f.state === 'jumping'));
});

// Runs the game until a resident picks an item up; returns the item and carrier
function untilPickedUp(game) {
  const { state, app, Config } = game;
  state.crowd.sinceCarry = 1000; // Overdue, so a free resident goes
  for (let i = 0; i < Math.round(60 / Config.LOOP.FIXED_DT); i++) {
    app.stepOnce();
    const item = state.physics.objects.find((o) => o.state === 'carried');
    if (item) {
      return { item, carrier: state.crowd.figures.find((f) => f.id === item.carrierId) };
    }
  }
  return {};
}

test('a resident carries an item off the plank, its weight moving with it, and it is gone', () => {
  const game = bootGame(11);
  const { state, app, Config, Physics } = game;
  Physics.placeObject(state.physics, 'light', -0.6);
  Physics.placeObject(state.physics, 'light', 0.6);

  const { item, carrier } = untilPickedUp(game);
  assert.ok(item && carrier, 'nobody picked an item up');
  assert.ok(carrier.carry && carrier.carry.objectId === item.id);

  let wasOffBeam = false;
  for (let i = 0; i < Math.round(60 / Config.LOOP.FIXED_DT) && state.physics.objects.includes(item); i++) {
    app.stepOnce();
    if (!state.physics.objects.includes(item)) {
      break;
    }
    if (carrier.offBeam) {
      wasOffBeam = true;
      assert.ok(item.offBeam);
      assert.ok(carrier.alpha < 1, 'fading away with it');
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

  assert.ok(wasOffBeam);
  assert.ok(!state.physics.objects.includes(item));
  assert.ok(!state.physics.groundObjects.includes(item));
  assert.ok(!state.crowd.figures.includes(carrier));
  assert.equal(state.physics.softResetCount, 0);
});

test('a lone light drop is carried away by jumping before the end', () => {
  const game = bootGame(21);
  const { state, app, Config, Physics } = game;
  const dropped = Physics.dropObject(state.physics, 'light', 0.3);
  const { item, carrier } = untilPickedUp(game);
  assert.equal(item, dropped);
  let sawJump = false;
  for (let i = 0; i < 1800 && state.physics.objects.includes(dropped); i++) {
    app.stepOnce();
    if (carrier.state === 'jumping' && state.physics.objects.includes(dropped)) {
      sawJump = true;
      assert.equal(carrier.jump.arc.fromX, Config.CROWD.CARRY_JUMP_X);
      assert.ok(dropped.offBeam, 'the item stops weighing at takeoff');
      assert.equal(Physics.computeTorque(state.physics).objectTorque, 0);
    }
  }
  assert.ok(sawJump);
  assert.ok(!state.physics.objects.includes(dropped));
  assert.ok(!state.crowd.figures.includes(carrier));
  assert.equal(state.physics.softResetCount, 0);
});

test('a lone coffee drop draws a leaner during ordinary play', () => {
  const { state, app, Config, Physics } = bootGame(21);
  const mug = Physics.dropObject(state.physics, 'medium', 0.27);
  let firstUse = null;
  for (let i = 0; i < Math.round(60 / Config.LOOP.FIXED_DT); i++) {
    app.stepOnce();
    if (firstUse === null && state.crowd.figures.some((f) => f.use?.objectId === mug.id)) {
      firstUse = i * Config.LOOP.FIXED_DT;
    }
  }
  assert.ok(firstUse !== null && firstUse < 15, `first use at ${firstUse}s`);
  assert.ok(state.crowd.stats.useKinds.lean > 0);
  assert.equal(state.physics.softResetCount, 0);
});

test('nobody picks up an item that would tip the beam on the way', () => {
  const game = bootGame(12);
  const { state, Physics } = game;
  // One medium item, nothing to balance it: even reaching takeoff tips the beam
  Physics.placeObject(state.physics, 'medium', 0.3);
  const { item } = untilPickedUp(game);
  assert.equal(item, undefined);
  assert.equal(state.physics.objects[0].state, 'resting');
  assert.equal(state.physics.softResetCount, 0);
});

test('a soft reset drops a carried item', () => {
  const game = bootGame(13);
  const { state, app, Physics } = game;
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

// Arcade difficulty is measured by how long the beam holds without drops:
// Easy 2:00, Medium 1:30, Hard 0:45 (Config.ARCADE[*].levelSeconds)
function secondsUntilTip(difficulty, seed) {
  const game = bootGame(seed, { difficulty, lean: true });
  const { state, app, Config } = game;
  const dt = Config.LOOP.FIXED_DT;
  const limit = Config.ARCADE[difficulty].levelSeconds * 2;
  for (let i = 1; i <= Math.round(limit / dt); i++) {
    app.stepOnce();
    if (state.physics.softResetCount > 0) {
      return i * dt;
    }
  }
  return Infinity;
}

for (const [difficulty, target] of [['easy', 120], ['medium', 90], ['hard', 45]]) {
  test('Arcade ' + difficulty + ': with no drops the beam tips after about ' + target + ' s', () => {
    const { Config } = bootGame();
    assert.equal(Config.ARCADE[difficulty].levelSeconds, target);
    for (const seed of [1, 2, 3]) {
      const tip = secondsUntilTip(difficulty, seed);
      // The crowd nudges the beam a little either way
      assert.ok(tip >= target * 0.85 && tip <= target * 1.15, `seed ${seed}: tipped at ${tip.toFixed(1)} s`);
    }
  });
}

test('after a tip the lean starts again from zero toward the other side', () => {
  const { state, app, Config, Physics } = bootGame(1, { difficulty: 'hard', lean: true });
  for (let i = 0; i < 100; i++) app.stepOnce();
  assert.ok(state.physics.leanTorque > 0);
  Physics.triggerSoftReset(state.physics, 1);
  assert.equal(state.physics.leanTorque, 0);
  assert.equal(state.physics.leanDir, -1);
  for (let i = 0; i < 3000 && state.physics.mode === 'soft_reset'; i++) app.stepOnce();
  for (let i = 0; i < 100; i++) app.stepOnce();
  assert.ok(state.physics.leanTorque < 0);
  assert.ok(Config.ARCADE.hard.levelSeconds > 0);
});

test('a drop on the other side holds the lean off', () => {
  const { state, app, Config, Physics } = bootGame(1, { difficulty: 'hard', lean: true });
  Physics.placeObject(state.physics, 'medium', -0.15);
  const steps = Math.round(Config.ARCADE.hard.levelSeconds * 1.15 / Config.LOOP.FIXED_DT);
  for (let i = 0; i < steps; i++) app.stepOnce();
  assert.equal(state.physics.softResetCount, 0);
});

test('Zen has no lean', () => {
  const game = bootGame(1, { lean: true });
  game.app.startMode('zen');
  assert.equal(game.state.physics.leanSeconds, 0);
  stepSeconds(game, 5);
  assert.equal(game.state.physics.leanTorque, 0);
});
