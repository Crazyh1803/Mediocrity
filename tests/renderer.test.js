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
    for (const state of ['idle', 'crossing', 'standing', 'hanging-out', 'posing']) {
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

test('a hopping figure is drawn above the deck, square to the beam', () => {
  const figure = spawn({ x: 0.5, state: 'leaving' });
  figure.lift = 0.08;
  const [at] = draw([figure]);
  const deck = deckPoint(0.5);
  const lift = 0.08 * WIDE.beamHalfLength;
  assertNear(at.x, deck.x + Math.sin(THETA) * lift);
  assertNear(at.y, deck.y - Math.cos(THETA) * lift);
  assert.equal(at.rotation, THETA);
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

// Path calls for one figure, relative to its feet
function shapeOf(figure, elapsed = 0) {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (target, key) => (...args) => {
      if (key === 'moveTo' || key === 'lineTo' || key === 'arc' || key === 'stroke' || key === 'fill') {
        calls.push([key, ...args]);
      }
    },
    set: () => true
  });
  Renderer.drawCrowd(ctx, WIDE, { theta: 0, crowd: [figure] }, Config.PALETTE, elapsed);
  return calls;
}

const headOf = (calls) => calls.find((call) => call[0] === 'arc');
const FIGURE_PX = WIDE.beamLength * 0.04;

test('every configured pose has its own shape, with finite points and no extra draw calls', () => {
  const stand = shapeOf(spawn({ x: 1.2, state: 'idle' }));
  const seen = new Set([JSON.stringify(stand)]);
  for (const pose of Config.CROWD.POSES) {
    assert.ok(Config.CROWD.POSE_SHAPES[pose], `no shape for ${pose}`);
    for (const state of ['posing', 'on-plank', 'hanging-out']) {
      const figure = spawn({ x: state === 'on-plank' ? 0.5 : 1.2, state });
      figure.pose = pose;
      const calls = shapeOf(figure);
      calls.forEach((call) => call.slice(1).forEach((v) => assert.ok(Number.isFinite(v))));
      assert.equal(calls.filter((c) => c[0] === 'stroke' || c[0] === 'fill').length, 4);
      if (state === 'posing') {
        seen.add(JSON.stringify(calls));
      }
    }
  }
  assert.equal(seen.size, Config.CROWD.POSES.length + 1);
});

test('arms go up above the head, and a sitting figure is lower', () => {
  const pose = (name) => {
    const figure = spawn({ x: 1.2, state: 'posing' });
    figure.pose = name;
    return shapeOf(figure);
  };
  const highest = (calls) => Math.min(...calls.filter((c) => c[0] === 'lineTo').map((c) => c[2]));
  const up = pose('arms-up');
  assert.ok(highest(up) < headOf(up)[2] + FIGURE_PX * 0.05);
  assert.ok(headOf(pose('sitting'))[2] > headOf(pose('stand'))[2] + FIGURE_PX * 0.25);
});

test('still figures move over time, out of step with each other', () => {
  const crowd = Crowd.createCrowd({ rng: () => 0.5 });
  const first = Crowd.spawn(crowd, { x: 1.2, state: 'idle' });
  const second = Crowd.spawn(crowd, { x: 1.2, state: 'idle' });

  assert.notDeepEqual(shapeOf(first, 0), shapeOf(first, 1));
  assert.notDeepEqual(shapeOf(first, 1), shapeOf(second, 1));
});

test('a still figure looks to both sides now and then', () => {
  const motion = Config.CROWD.IDLE_MOTION;
  const saved = motion.SWAY_RAD;
  motion.SWAY_RAD = 0; // Leaves the look as the only sideways head movement
  try {
    const figure = spawn({ x: 1.2, state: 'idle' });
    const xs = [];
    for (let t = 0; t < motion.LOOK_PERIOD_SEC * 2; t += 0.1) {
      xs.push(headOf(shapeOf(figure, t))[1]);
    }
    assertNear(Math.min(...xs), -motion.LOOK_SHIFT * FIGURE_PX);
    assertNear(Math.max(...xs), motion.LOOK_SHIFT * FIGURE_PX);
    const ahead = xs.filter((x) => Math.abs(x) < 1e-9).length;
    assert.ok(ahead > xs.length / 2, 'looks ahead most of the time');
  } finally {
    motion.SWAY_RAD = saved;
  }
});

test('walkers do not idle, and a strolling hangout swings its legs', () => {
  for (const state of ['walking', 'crossing', 'jumping', 'sliding']) {
    const figure = spawn({ x: 0.5, state });
    assert.deepEqual(shapeOf(figure, 0), shapeOf(figure, 1.7), state);
  }

  const stroller = spawn({ x: 1.2, state: 'hanging-out' });
  stroller.hangout = { kind: 'side', phase: 'walking' };
  const before = shapeOf(stroller, 0);
  assert.deepEqual(shapeOf(stroller, 1.7), before);
  stroller.x += 0.01;
  assert.notDeepEqual(shapeOf(stroller, 0), before);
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
