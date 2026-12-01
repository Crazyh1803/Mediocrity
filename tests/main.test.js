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

function bootGame() {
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

test('the game starts with idle members on both sides and no commute waves', () => {
  const { state, Config, Crowd } = bootGame();
  const count = Config.CROWD.SIZE_PER_SIDE;

  for (const side of [Crowd.SIDES.LEFT, Crowd.SIDES.RIGHT]) {
    assert.equal(state.crowd.figures.filter((f) => f.side === side).length, count);
  }
  assert.ok(state.crowd.figures.every((f) => f.state === Crowd.STATES.IDLE));
  assert.equal(state.crowd.timeToNextWave, Infinity);
});

test('side members hang out, pose and cross during normal play', () => {
  const { state, app, Config, Crowd } = bootGame();
  const { CROSSING, HANGING_OUT, POSING } = Crowd.STATES;
  const seen = new Set();

  // Five minutes of game time
  for (let i = 0; i < Math.round(300 / Config.LOOP.FIXED_DT); i++) {
    app.stepOnce();
    state.crowd.figures.forEach((f) => seen.add(f.state));
  }

  for (const expected of [CROSSING, HANGING_OUT, POSING]) {
    assert.ok(seen.has(expected), 'never seen: ' + expected);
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
  assert.deepEqual(ids.slice(0, 2), [grounded.id, jumper.id]);
  assert.ok(!ids.includes(walker.id));
  assert.equal(ids.length, 2 * Config.CROWD.SIZE_PER_SIDE); // Topped back up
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

  assert.deepEqual(Array.from(seen, (o) => ({ ...o })),
    [{ id: resting.id, x: -0.3, radius: Config.WEIGHT_TIERS.light.radiusNorm }]);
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

test('a soft reset clears the plank, then tops the sides back up', () => {
  const { state, app, Config, Physics, Crowd } = bootGame();
  const before = state.crowd;
  // One side member is out on the plank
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
  assert.notEqual(state.crowd, before);
  assert.equal(state.crowd.figures.length, 2 * Config.CROWD.SIZE_PER_SIDE);
  assert.ok(!state.crowd.figures.includes(member));
  assert.ok(state.crowd.figures.every((f) => f.offBeam));
  const xs = Array.from(state.crowd.figures, (f) => f.x).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    assert.ok(xs[i] - xs[i - 1] >= Config.CROWD.MIN_SPACING - 1e-9);
  }
  assert.equal(state.physics.crowd, state.crowd.figures);
});
