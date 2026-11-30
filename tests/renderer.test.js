'use strict';

// Run from the project folder:  node tests/renderer.test.js
// Covers where and in what order Renderer.drawCrowd places figures. A stub
// context records each figure's origin and rotation; nothing is rasterised.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

const context = vm.createContext({});
for (const file of ['js/config.js', 'js/physics.js', 'js/crowd.js', 'js/renderer.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
}
const { Config, Crowd, Renderer } = context.Mediocrity;

const THETA = 0.2; // Right end low

function makeLayout(width, beamLength, fulcrumHeight) {
  return {
    width,
    scale: 1,
    fulcrumX: width / 2,
    fulcrumY: 400,
    fulcrumHeight,
    groundY: 400 + fulcrumHeight,
    beamLength,
    beamHalfLength: beamLength / 2,
    beamThickness: 26
  };
}

const WIDE = makeLayout(1280, 840, 122);
const NARROW = makeLayout(390, 343, 62); // Phone held upright

// Figures in the order drawn: { x, y, rotation }
function draw(figures, layout = WIDE, theta = THETA) {
  const drawn = [];
  const ctx = new Proxy({}, {
    get: (target, key) => (...args) => {
      if (key === 'translate') {
        drawn.push({ x: args[0], y: args[1] });
      } else if (key === 'rotate') {
        drawn[drawn.length - 1].rotation = args[0];
      }
    },
    set: () => true
  });
  Renderer.drawCrowd(ctx, layout, { theta, crowd: figures }, Config.PALETTE);
  return drawn;
}

function spawn(options) {
  return Crowd.spawn(Crowd.createCrowd({ rng: () => 0.5 }), options);
}

function deckPoint(x, layout = WIDE, theta = THETA) {
  return Renderer.getObjectScreenPosition({ x }, layout, theta);
}

function assertNear(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not near ${expected}`);
}

test('side members stand upright on the drawn ground, whatever the tilt', () => {
  for (const layout of [WIDE, NARROW]) {
    for (const state of ['idle', 'crossing', 'standing']) {
      for (const x of [-1.2, 1.2]) {
        const [at] = draw([spawn({ x, state })], layout);
        assert.equal(at.y, layout.groundY);
        assert.equal(at.rotation, 0);
        assert.equal(Math.sign(at.x - layout.fulcrumX), Math.sign(x));
      }
    }
  }
});

test('every starting side spot is on screen and distinct on wide and narrow screens', () => {
  for (const layout of [WIDE, NARROW]) {
    const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: () => 0.5 }));
    const drawn = draw(crowd.figures, layout);
    assert.equal(drawn.length, crowd.figures.length);
    drawn.forEach((at) => assert.ok(at.x > 0 && at.x < layout.width, `x ${at.x}`));
    assert.equal(new Set(drawn.map((at) => at.x)).size, drawn.length);
  }
});

test('plank members stand on the deck and tilt with it', () => {
  for (const state of ['crossing', 'on-plank', 'walking', 'idle']) {
    const [at] = draw([spawn({ x: 0.5, state })]);
    assert.deepEqual({ x: at.x, y: at.y }, { ...deckPoint(0.5) });
    assert.equal(at.rotation, THETA);
  }
});

test('a crosser steps between deck and ground without a jolt', () => {
  const edge = Config.CROWD.PLANK_RIGHT_X;
  const figure = spawn({ x: edge, state: 'crossing' });
  let previous = draw([figure])[0];

  for (let i = 1; i <= 50; i++) {
    figure.x = edge + (Config.CROWD.MIN_SPACING * i) / 50;
    figure.side = 'right';
    const [at] = draw([figure]);
    assert.ok(Math.hypot(at.x - previous.x, at.y - previous.y) < 8);
    previous = at;
  }
  assertNear(previous.y, WIDE.groundY);
});

test('commuters walking off an end stay in line with the beam', () => {
  const [at] = draw([spawn({ x: 1.02, state: 'leaving' })]);
  assert.deepEqual({ x: at.x, y: at.y }, { ...deckPoint(1.02) });
});

test('a jump runs from the deck, through the air, to the drawn ground', () => {
  for (const layout of [WIDE, NARROW]) {
    const crowd = Crowd.createCrowd({ rng: () => 0 }); // Always jumps
    const figure = Crowd.spawn(crowd, { x: 0.5, direction: 1, state: 'on-plank' });
    Object.assign(figure, { targetX: 1.2, stayTime: 0.001 });
    Crowd.update(crowd, 0.01, THETA);
    assert.equal(figure.state, 'jumping');

    const [start] = draw([figure], layout);
    // createJumpArc starts at -x * sin(theta); the deck point matches it
    assertNear(start.x, deckPoint(0.5, layout).x);
    assertNear(start.y, deckPoint(0.5, layout).y);

    const heights = [];
    let last = start;
    while (figure.state === 'jumping') {
      Crowd.update(crowd, 0.01, THETA);
      [last] = draw([figure], layout);
      heights.push(last.y);
    }
    assert.ok(Math.min(...heights) < start.y, 'rises above the take-off point');
    assert.ok(Math.max(...heights) <= layout.groundY + 1e-6, 'never below the ground');
    assert.equal(last.y, layout.groundY);
    assert.equal(last.rotation, 0);
  }
});

test('ground figures draw first, then the plank, then jumpers', () => {
  const jumper = spawn({ x: -0.5, state: 'jumping' });
  Object.assign(jumper, {
    y: 0.4,
    jump: { arc: { fromX: -0.3, fromY: 0, toX: -1.2, toY: -0.32, duration: 1 }, elapsed: 0.5 }
  });
  const high = spawn({ x: -0.8, state: 'on-plank' });
  const low = spawn({ x: 0.8, state: 'on-plank' });
  const ground = spawn({ x: 1.2, state: 'idle' });
  const figures = [jumper, low, high, ground];
  const original = figures.slice();

  const drawn = draw(figures);

  assert.equal(drawn[0].y, WIDE.groundY);
  assertNear(drawn[1].x, deckPoint(-0.8).x);
  assertNear(drawn[2].x, deckPoint(0.8).x);
  assert.equal(drawn[3].rotation, THETA / 2);
  assert.deepEqual(figures, original, 'the shared figure list keeps its order');
});
