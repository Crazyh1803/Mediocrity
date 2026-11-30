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
