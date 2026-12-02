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

test('starting residents are drawn apart on a narrow screen', () => {
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: () => 0.5 }));
  const drawn = draw(crowd.figures, NARROW);
  assert.equal(drawn.length, crowd.figures.length);
  const xs = drawn.map((at) => at.x).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) {
    assert.ok(xs[i] - xs[i - 1] >= 9, `${xs[i - 1]} and ${xs[i]} pile up`);
  }
});

test('plank members stand on the deck and tilt with it', () => {
  for (const state of ['strolling', 'on-plank', 'walking', 'idle']) {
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

test('commuters walking off an end stay in line with the beam', () => {
  const [at] = draw([spawn({ x: 1.02, state: 'leaving' })]);
  assert.deepEqual({ x: at.x, y: at.y }, { ...deckPoint(1.02) });
});

test('a jump runs from the deck, through the air, to the drawn ground', () => {
  for (const layout of [WIDE, NARROW]) {
    const crowd = Crowd.createCrowd({ rng: () => 0, waves: false });
    // Leaving the plank with a jump, just inside the take-off distance
    const figure = Crowd.spawn(crowd, { x: 0.95, direction: 1, state: 'strolling' });
    Object.assign(figure, { targetX: 1, plan: { kind: 'exit', jump: true } });
    Crowd.update(crowd, 0.01, THETA);
    assert.equal(figure.state, 'jumping');
    const fromX = figure.jump.arc.fromX;

    const [start] = draw([figure], layout);
    // createJumpArc starts at -x * sin(theta); the deck point matches it
    assertNear(start.x, deckPoint(fromX, layout).x);
    assertNear(start.y, deckPoint(fromX, layout).y);

    const heights = [];
    let previousAlpha = figure.alpha;
    while (crowd.figures.includes(figure)) {
      Crowd.update(crowd, 0.01, THETA);
      assert.ok(figure.alpha <= previousAlpha, 'fades throughout the jump');
      previousAlpha = figure.alpha;
      const [at] = draw(crowd.figures, layout);
      if (at) heights.push(at.y);
    }
    assert.ok(Math.min(...heights) < start.y, 'rises above the take-off point');
    assert.ok(Math.max(...heights) <= layout.groundY + 1e-6, 'never below the ground');
    assert.equal(figure.alpha, 0);
    assert.equal(figure.y, Config.PHYSICS.GROUND_Y);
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

test('yoga and dancing change poses, and the butterfly seat has wide knees and close feet', () => {
  const figure = spawn({ x: 0.5, state: 'posing' });
  for (const pose of ['yoga', 'dance']) {
    figure.pose = pose;
    const poses = new Set([0, 0.5, 1, 2, 4].map((time) => JSON.stringify(shapeOf(figure, time))));
    assert.ok(poses.size > 2, pose);
  }
  figure.pose = 'meditate';
  const [foot, knee, , otherKnee, otherFoot] = shapeOf(figure).slice(0, 5);
  assert.ok(Math.abs(knee[1] - otherKnee[1]) > Math.abs(foot[1] - otherFoot[1]) * 4);
  assert.ok(headOf(shapeOf(figure))[2] > -FIGURE_PX * 0.6);
});

test('sparring figures draw swords and change guard', () => {
  const figure = spawn({ x: 0.5, state: 'sparring' });
  figure.spar = { partnerId: 2, lead: true, ready: true };
  const poses = [0, 0.5, 1, 1.5].map((time) => shapeOf(figure, time));
  assert.ok(poses.every((calls) => calls.filter(([kind]) => kind === 'stroke').length === 4));
  assert.ok(new Set(poses.map((calls) => JSON.stringify(calls))).size > 1);
});

test('every configured pose has its own shape, with finite points and no extra draw calls', () => {
  const stand = shapeOf(spawn({ x: 1.2, state: 'idle' }));
  const seen = new Set([JSON.stringify(stand)]);
  for (const pose of Config.CROWD.POSES) {
    assert.ok(Config.CROWD.POSE_SHAPES[pose], `no shape for ${pose}`);
    for (const state of ['posing', 'on-plank', 'idle']) {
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

test('walkers do not idle, and a stroller on the plank swings its legs', () => {
  for (const state of ['walking', 'strolling', 'jumping', 'sliding']) {
    const figure = spawn({ x: 0.5, state });
    assert.deepEqual(shapeOf(figure, 0), shapeOf(figure, 1.7), state);
  }

  const stroller = spawn({ x: 0.6, state: 'strolling' });
  const before = shapeOf(stroller, 0);
  assert.deepEqual(shapeOf(stroller, 1.7), before);
  stroller.x += 0.01;
  assert.notDeepEqual(shapeOf(stroller, 0), before);
});

test('a speaker gestures under a speech mark; a listener nods', () => {
  const speaker = spawn({ x: 1.2, state: 'talking' });
  speaker.talk = { groupId: 1, speaking: true };
  const listener = spawn({ x: 1.24, state: 'talking' });
  listener.talk = { groupId: 1, speaking: false };

  const ellipses = (figure) => {
    let count = 0;
    const ctx = new Proxy({}, {
      get: (target, key) => (...args) => {
        if (key === 'ellipse') count++;
      },
      set: () => true
    });
    Renderer.drawCrowd(ctx, WIDE, { theta: 0, crowd: [figure] }, Config.PALETTE, 0);
    return count;
  };
  assert.equal(ellipses(speaker), 1);
  assert.equal(ellipses(listener), 0);

  // The speaker swaps between two shapes over time
  const shapes = new Set();
  for (let t = 0; t < 4; t += 0.1) shapes.add(JSON.stringify(shapeOf(speaker, t).filter((c) => c[0] !== 'arc')));
  assert.ok(shapes.size >= 2);

  // The listener's head dips now and then, never rises
  const heads = [];
  for (let t = 0; t < 3; t += 0.05) heads.push(headOf(shapeOf(listener, t))[2]);
  assert.ok(Math.max(...heads) > Math.min(...heads) + FIGURE_PX * 0.02);
});

test('a carrier holds its item overhead, and items set down lie on the ground', () => {
  const carrier = spawn({ x: 0.5, direction: 1, state: 'strolling' });
  carrier.carry = { objectId: 7 };
  const item = { id: 7, tier: 'light', radiusNorm: 0.042, state: 'carried', carrierId: carrier.id, x: 0.5 };
  const translates = [];
  const ctx = new Proxy({}, {
    get: (target, key) => (...args) => {
      if (key === 'translate') translates.push(args);
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return { addColorStop() {} };
    },
    set: () => true
  });
  Renderer.drawObjects(ctx, WIDE, { theta: 0, crowd: [carrier], objects: [item] }, 0, Config.PALETTE);
  const feet = deckPoint(0.5, WIDE, 0);
  assertNear(translates[0][0], feet.x);
  assertNear(translates[0][1], feet.y);
  assert.ok(translates[1][1] < -FIGURE_PX * 0.9, 'above the head');

  // Arms up while walking
  const walkingArms = shapeOf(carrier);
  delete carrier.carry;
  assert.notDeepEqual(shapeOf(carrier), walkingArms);

  const grounded = { id: 8, tier: 'medium', radiusNorm: 0.062, state: 'grounded', x: 1.1, alpha: 0.5 };
  const spots = [];
  const groundCtx = new Proxy({}, {
    get: (target, key) => (...args) => {
      if (key === 'translate') spots.push(args);
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return { addColorStop() {} };
    },
    set: () => true
  });
  Renderer.drawGroundObjects(groundCtx, WIDE, { groundObjects: [grounded] }, 0, Config.PALETTE);
  assert.equal(spots[0][1], WIDE.groundY);
  assertNear(spots[0][0], Renderer.getGroundPosition(1.1, WIDE, FIGURE_PX).x);
});

test('plank figures draw from high to low, then jumpers draw above them', () => {
  const jumper = spawn({ x: -0.5, state: 'jumping' });
  Object.assign(jumper, {
    y: 0.4,
    jump: { arc: { fromX: -0.3, fromY: 0, toX: -1.2, toY: -0.32, duration: 1 }, elapsed: 0.5 }
  });
  const high = spawn({ x: -0.8, state: 'on-plank' });
  const low = spawn({ x: 0.8, state: 'on-plank' });
  const figures = [jumper, low, high];
  const original = figures.slice();

  const drawn = draw(figures);

  assertNear(drawn[0].x, deckPoint(-0.8).x);
  assertNear(drawn[1].x, deckPoint(0.8).x);
  assert.equal(drawn[2].rotation, THETA / 2);
  assert.deepEqual(figures, original, 'the shared figure list keeps its order');
});
