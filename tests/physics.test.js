'use strict';

// Run from the project folder:  node tests/physics.test.js
// No dependencies. The game stays classic-script; the files are evaluated in a vm context.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function read(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

function loadGame() {
  const context = vm.createContext({});
  for (const file of ['js/config.js', 'js/physics.js', 'js/crowd.js']) {
    vm.runInContext(read(file), context, { filename: path.join(ROOT, file) });
  }
  return context.Mediocrity;
}

const { Config, Physics, Crowd } = loadGame();
const DT = Config.LOOP.FIXED_DT;
const DEG = Math.PI / 180;
const GOLDEN = 4.5 * DEG;
const TIP = 18 * DEG;

function createWorld() {
  return Physics.createWorld(Config);
}

function run(world, seconds, onStep) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    Physics.step(world, DT);
    if (onStep) {
      onStep();
    }
  }
}

function stepUntil(world, done, maxSeconds) {
  for (let i = 0; i < Math.round(maxSeconds / DT); i++) {
    Physics.step(world, DT);
    if (done()) {
      return;
    }
  }
  assert.fail('condition not reached within ' + maxSeconds + 's');
}

// A world with one custom mass chosen so the beam settles at the given angle
function worldWithEquilibrium(deg) {
  const world = createWorld();
  const x = deg < 0 ? -0.9 : 0.9;
  const mass = Math.abs(deg) * DEG * world.params.SPRING_K / Math.abs(x);
  Physics.placeObject(world, 'light', x, { mass });
  return world;
}

function assertClose(actual, expected, tolerance, label) {
  assert.ok(
    Math.abs(actual - expected) <= (tolerance || 1e-9),
    (label || 'value') + ': expected ' + expected + ', got ' + actual
  );
}

// -----------------------------------------------------------------------------
// Mass tiers
// -----------------------------------------------------------------------------
test('weight tiers have exact masses 1.5 / 3.5 / 6.5', () => {
  assert.equal(Object.keys(Config.WEIGHT_TIERS).join(), 'light,medium,heavy');
  const expected = [['light', '1', 1.5], ['medium', '2', 3.5], ['heavy', '3', 6.5]];
  expected.forEach(([id, key, mass], index) => {
    assert.equal(Config.WEIGHT_TIERS[id].mass, mass);
    for (const ref of [id, key, index]) {
      assert.equal(Physics.getWeightTier(ref).mass, mass, 'lookup by ' + ref);
    }
    assert.equal(Physics.dropObject(createWorld(), id, 0).mass, mass);
  });
});

// -----------------------------------------------------------------------------
// Torque direction and leverage
// -----------------------------------------------------------------------------
test('torque is mass * x for every tier and position', () => {
  for (const tier of ['light', 'medium', 'heavy']) {
    for (const x of [-0.8, -0.25, 0, 0.4, 0.9]) {
      const world = createWorld();
      Physics.placeObject(world, tier, x);
      assertClose(Physics.computeTorque(world).objectTorque, Config.WEIGHT_TIERS[tier].mass * x);
    }
  }
});

test('torques add up, and leverage lets a light item balance a heavy one', () => {
  const world = createWorld();
  Physics.placeObject(world, 'heavy', 0.15);
  Physics.placeObject(world, 'light', -0.65);
  assertClose(Physics.computeTorque(world).objectTorque, 0, 1e-12);
  run(world, 5);
  assertClose(world.theta, 0, 1e-9, 'balanced theta');

  Physics.placeObject(world, 'medium', 0.2);
  assertClose(Physics.computeTorque(world).objectTorque, 0.7, 1e-12);
});

test('positive x tips the right end down, negative x the left end', () => {
  const right = createWorld();
  const left = createWorld();
  Physics.placeObject(right, 'medium', 0.25);
  Physics.placeObject(left, 'medium', -0.25);
  run(right, 2);
  run(left, 2);

  assert.ok(right.theta > 0 && right.omega > 0);
  assert.ok(Physics.getBeamSurfaceY(1, right.theta) < 0, 'right end is low');
  assert.ok(right.objects[0].y < 0);
  assert.ok(left.theta < 0 && left.omega < 0);
  assert.ok(Physics.getBeamSurfaceY(-1, left.theta) < 0, 'left end is low');
  assert.ok(left.objects[0].y < 0);
  assertClose(left.theta, -right.theta, 1e-12, 'mirror symmetry');
});

test('net torque includes spring and damping, and alpha = net / inertia', () => {
  const world = createWorld();
  Physics.placeObject(world, 'medium', 0.5);
  world.theta = 0.1;
  world.omega = -0.2;
  const p = world.params;
  const torque = Physics.computeTorque(world);
  const net = 3.5 * 0.5 - p.SPRING_K * 0.1 - p.DAMPING_C * -0.2;
  assertClose(torque.netTorque, net);
  assertClose(torque.angularAccel, net / p.INERTIA);
});

test('falling items add torque only after landing; drops clamp to the drop zone', () => {
  const world = createWorld();
  const item = Physics.dropObject(world, 'heavy', 0.2);
  assert.equal(item.state, 'falling');
  assert.equal(Physics.computeTorque(world).objectTorque, 0);
  stepUntil(world, () => item.state === 'resting', 3);
  assertClose(Physics.computeTorque(world).objectTorque, 6.5 * item.x);
  assertClose(item.x, 0.2);

  assert.equal(Physics.dropObject(world, 'light', 5).x, 0.92);
  assert.equal(Physics.dropObject(world, 'light', -5).x, -0.92);
});

// -----------------------------------------------------------------------------
// Optional crowd argument
// -----------------------------------------------------------------------------
test('a passed crowd adds its mass and position to torque and centre of gravity', () => {
  const world = createWorld();
  const crowd = Crowd.createCrowd({ rng: () => 0.5 });
  Physics.placeObject(world, 'medium', -0.2);
  Crowd.spawn(crowd, { x: 0.6 });
  Crowd.spawn(crowd, { x: 0.2 });
  Crowd.spawn(crowd, { x: 1.05 }); // off the beam, weighs nothing

  const alone = Physics.computeTorque(world);
  assert.equal(alone.crowdTorque, 0);
  assertClose(alone.totalMass, 3.5);
  assertClose(alone.centerOfGravity, -0.2);

  const mass = Config.CROWD.SILHOUETTE_MASS;
  const both = Physics.computeTorque(world, crowd);
  assertClose(both.objectTorque, alone.objectTorque);
  assertClose(both.crowdTorque, mass * 0.8);
  assertClose(both.externalTorque, -0.7 + mass * 0.8);
  assertClose(both.netTorque, both.externalTorque);
  assertClose(both.totalMass, 3.5 + 2 * mass);
  assertClose(both.centerOfGravity, both.externalTorque / both.totalMass);
});

test('an empty world and crowd have their centre of gravity at the fulcrum', () => {
  const torque = Physics.computeTorque(createWorld(), Crowd.createCrowd());
  assert.equal(torque.totalMass, 0);
  assert.equal(torque.centerOfGravity, 0);
});

test('a crowd sharing world.crowd is counted once', () => {
  const world = createWorld();
  const crowd = Crowd.createCrowd();
  Crowd.spawn(crowd, { x: 0.5 });
  world.crowd = crowd.figures;
  const torque = Physics.computeTorque(world, crowd);
  assertClose(torque.crowdTorque, 0.5 * Config.CROWD.SILHOUETTE_MASS);
  assertClose(torque.totalMass, Config.CROWD.SILHOUETTE_MASS);
});

for (const dt of [DT, 0.5]) {
  test('the balance follows a silhouette that moves (dt = ' + dt.toFixed(4) + ')', () => {
    const world = createWorld();
    const crowd = Crowd.createCrowd({ rng: () => 0.5 });
    const figure = Crowd.spawn(crowd, { x: 0.3, state: 'standing' });

    Physics.step(world, dt, crowd);
    assertClose(world.crowdTorque, figure.mass * 0.3);
    assert.ok(world.theta > 0, 'right end tips down');

    figure.x = -0.3;
    Physics.step(world, dt, crowd);
    assertClose(world.crowdTorque, figure.mass * -0.3);
  });
}

// -----------------------------------------------------------------------------
// Jump arc
// -----------------------------------------------------------------------------
test('a jump arc lands on its target on either side, from any take-off height', () => {
  const ground = Config.PHYSICS.GROUND_Y;
  const gravity = Config.PHYSICS.DROP_GRAVITY;
  const upSpeed = Config.CROWD.JUMP_UP_SPEED;

  for (const side of [-1, 1]) {
    const durations = [];
    for (const fromY of [-0.3, 0, 0.3]) {
      const arc = Physics.createJumpArc(0.5 * side, fromY, 1.32 * side, ground, upSpeed, Config.PHYSICS);
      const T = arc.duration;
      durations.push(T);
      assertClose(fromY + upSpeed * T - 0.5 * gravity * T * T, ground, 1e-9, 'height at touchdown');
      assertClose(0.5 * side + arc.vx * T, 1.32 * side, 1e-9, 'x at touchdown');

      let previous = 0.5 * side;
      for (let i = 1; i < 100; i++) {
        const point = Physics.getJumpArcPoint(arc, T * i / 100);
        assert.equal(point.landed, false);
        assert.ok((point.x - previous) * side > 0, 'flies toward its side');
        assert.ok(point.y > ground, 'stays above the ground until landing');
        previous = point.x;
      }

      const end = Physics.getJumpArcPoint(arc, T);
      assert.equal(end.landed, true);
      assert.equal(end.x, 1.32 * side);
      assert.equal(end.y, ground);
    }
    assert.ok(durations[0] < durations[1] && durations[1] < durations[2], 'higher means longer');
  }
});

test('a jump arc with no take-off speed only falls, and waits at its start before take-off', () => {
  const arc = Physics.createJumpArc(0.2, 0.1, 1.1, Config.PHYSICS.GROUND_Y, 0);
  assertClose(arc.gravity, Config.PHYSICS.DROP_GRAVITY);
  assertClose(arc.duration, Math.sqrt(2 * (0.1 - Config.PHYSICS.GROUND_Y) / arc.gravity));

  const early = Physics.getJumpArcPoint(arc, -1);
  assert.equal(early.x, 0.2);
  assert.equal(early.y, 0.1);
  assert.equal(early.landed, false);

  let previous = 0.1;
  for (let i = 1; i <= 20; i++) {
    const y = Physics.getJumpArcPoint(arc, arc.duration * i / 20).y;
    assert.ok(y < previous, 'keeps falling');
    previous = y;
  }
});

// -----------------------------------------------------------------------------
// Heavy damping stability
// -----------------------------------------------------------------------------
test('damping is heavy but slightly under critical', () => {
  const p = createWorld().params;
  const zeta = p.DAMPING_C / (2 * Math.sqrt(p.SPRING_K * p.INERTIA));
  assert.ok(zeta > 0.8 && zeta < 1, 'zeta = ' + zeta);
});

for (const dt of [DT, 1 / 30, 0.5]) {
  test('loaded beam settles without oscillation blowup (dt = ' + dt.toFixed(4) + ')', () => {
    const world = createWorld();
    const item = Physics.placeObject(world, 'medium', 0.3);
    const target = 3.5 * 0.3 / world.params.SPRING_K;
    let reached = false;

    for (let t = 0; t < 40; t += dt) {
      Physics.step(world, dt);
      assert.ok(Number.isFinite(world.theta) && Number.isFinite(world.omega));
      assert.ok(world.theta >= 0 && world.theta <= target * 1.01, 'overshoot: ' + world.theta);
      reached = reached || world.theta >= target * 0.99;
      if (reached) {
        assert.ok(world.theta >= target * 0.99, 'rang back after settling');
      }
    }
    assertClose(world.theta, target, 1e-5, 'resting angle');
    assertClose(world.omega, 0, 1e-5, 'resting velocity');

    Physics.removeObject(world, item.id);
    for (let t = 0; t < 40; t += dt) {
      Physics.step(world, dt);
      assert.ok(world.theta >= -target * 0.01 && world.theta <= target * 1.01);
    }
    assertClose(world.theta, 0, 1e-5, 'return to level');
    assert.equal(world.softResetCount, 0);
  });
}

test('an unloaded kick loses energy every second and dies out', () => {
  const world = createWorld();
  const p = world.params;
  const energy = () => 0.5 * p.INERTIA * world.omega ** 2 + 0.5 * p.SPRING_K * world.theta ** 2;
  world.omega = 0.2;
  let previous = energy();
  for (let second = 0; second < 20; second++) {
    run(world, 1);
    assert.ok(energy() < previous, 'energy grew in second ' + second);
    previous = energy();
  }
  assertClose(world.theta, 0, 1e-4);
  assert.equal(world.softResetCount, 0);
});

test('identical inputs give identical results', () => {
  const play = () => {
    const world = createWorld();
    Physics.dropObject(world, 'heavy', 0.35);
    run(world, 1);
    Physics.dropObject(world, 'medium', -0.6);
    run(world, 12);
    return JSON.stringify([world.theta, world.omega, world.playtimeSeconds, world.objects]);
  };
  assert.equal(play(), play());
});

// -----------------------------------------------------------------------------
// Zone thresholds
// -----------------------------------------------------------------------------
test('zone thresholds sit exactly at 4.5 and 18 degrees', () => {
  assert.equal(Config.PHYSICS.GOLDEN_MEAN_DEG, 4.5);
  assert.equal(Config.PHYSICS.TIPPING_POINT_DEG, 18);

  const params = createWorld().params;
  for (const sign of [1, -1]) {
    const drift = sign > 0 ? 'overachievers' : 'slackers';
    const cases = [
      [0, 'golden_mean'], [4.499, 'golden_mean'], [4.5, 'golden_mean'],
      [4.501, drift], [17.999, drift], [18, drift],
      [18.001, 'tipping']
    ];
    for (const [deg, zone] of cases) {
      assert.equal(Physics.classifyZone(sign * deg * DEG, params), zone, sign * deg + ' deg');
    }
  }
});

test('simulated beam changes zone on the correct side of each threshold', () => {
  for (const sign of [1, -1]) {
    const drift = sign > 0 ? 'overachievers' : 'slackers';
    for (const [deg, zone] of [[4.4, 'golden_mean'], [4.6, drift], [17.9, drift]]) {
      const world = worldWithEquilibrium(sign * deg);
      run(world, 30);
      assertClose(world.thetaDeg, sign * deg, 1e-3);
      assert.equal(world.zone, zone, sign * deg + ' deg');
      assert.equal(world.softResetCount, 0);
    }
    const tipped = worldWithEquilibrium(sign * 18.5);
    stepUntil(tipped, () => tipped.mode === 'soft_reset', 30);
    assert.ok(Math.abs(tipped.theta) > TIP);
    assert.equal(tipped.zone, 'tipping');
    assert.equal(tipped.softReset.direction, sign);
  }
});

// -----------------------------------------------------------------------------
// Soft reset
// -----------------------------------------------------------------------------
for (const direction of [1, -1]) {
  const side = direction > 0 ? 'right' : 'left';

  test('soft reset (' + side + '): items slide off the low end, then 1.5s return to 0', () => {
    const world = createWorld();
    assert.equal(world.params.SOFT_RESET_DURATION, 1.5);
    Physics.placeObject(world, 'heavy', 0.9 * direction);
    Physics.placeObject(world, 'light', -0.3 * direction); // starts on the high side
    stepUntil(world, () => world.mode === 'soft_reset', 10);

    assert.equal(world.softReset.direction, direction);
    assert.equal(world.softReset.phase, 'sliding');
    assert.equal(world.friction, 0);
    assert.ok(world.theta * direction > TIP);
    assert.ok(world.stepEvents.some((e) => e.type === 'soft_reset_start'));
    assert.equal(Physics.canDrop(world), false);
    assert.equal(Physics.dropObject(world, 'light', 0), null);

    const items = Array.from(world.objects);
    assert.ok(items.every((item) => item.state === 'sliding'));
    const lastX = items.map((item) => item.x * direction);
    const frozenPlaytime = world.playtimeSeconds;
    let slideSteps = 0;

    while (world.softReset.phase === 'sliding') {
      Physics.step(world, DT);
      slideSteps += 1;
      assert.ok(slideSteps * DT < 5, 'items never cleared the beam');
      assert.ok(world.theta * direction >= TIP - 1e-12);
      assert.ok(world.theta * direction <= world.params.MAX_TILT_RAD + 1e-12);
      assert.equal(world.playtimeSeconds, frozenPlaytime);
      items.forEach((item, i) => {
        if (world.objects.includes(item)) {
          assert.ok(item.x * direction > lastX[i], 'item moved away from the low end');
          lastX[i] = item.x * direction;
        }
      });
    }

    assert.equal(world.objects.length, 0);
    for (const item of items) {
      assert.ok(item.offBeam && item.x * direction > 1, 'left over the low end');
      assert.ok(item.alpha <= 1e-9, 'faded out');
    }

    const start = world.theta;
    let previous = Math.abs(start);
    let returnSteps = 0;
    while (world.mode === 'soft_reset') {
      Physics.step(world, DT);
      returnSteps += 1;
      assert.ok(returnSteps <= 90, 'return took longer than 1.5s');
      assert.ok(Math.abs(world.theta) < previous, 'return is monotonic');
      previous = Math.abs(world.theta);
      if (world.mode === 'soft_reset') {
        assert.ok(world.theta * direction > 0);
        assert.equal(world.playtimeSeconds, frozenPlaytime);
      }
      if (returnSteps === 45) {
        assertClose(world.theta, start * 0.5, 1e-9, 'halfway angle');
      }
    }

    assert.equal(returnSteps, 90);
    assertClose(returnSteps * DT, 1.5);
    assert.equal(world.theta, 0);
    assert.equal(world.omega, 0);
    assert.equal(world.mode, 'active');
    assert.equal(world.friction, 1);
    assert.equal(world.softReset.phase, 'idle');
    assert.equal(world.softResetCount, 1);
    assert.equal(world.zone, 'golden_mean');
    assert.ok(world.stepEvents.some((e) => e.type === 'soft_reset_complete'));
    assertClose(world.playtimeSeconds, frozenPlaytime + DT, 1e-9, 'clock resumes');
    assert.equal(Physics.canDrop(world), true);
  });
}

test('soft reset also clears an item that is still falling', () => {
  const world = createWorld();
  Physics.placeObject(world, 'heavy', 0.9);
  stepUntil(world, () => world.theta > 16 * DEG, 10);
  const late = Physics.dropObject(world, 'medium', -0.5);
  stepUntil(world, () => world.mode === 'soft_reset', 1);
  assert.equal(late.state, 'falling');
  stepUntil(world, () => world.mode === 'active', 10);
  assert.equal(world.objects.length, 0);
  assert.equal(world.theta, 0);
});

// -----------------------------------------------------------------------------
// Golden Mean playtime clock
// -----------------------------------------------------------------------------
test('clock ticks at 1.0x while level', () => {
  const world = createWorld();
  run(world, 10);
  assertClose(world.playtimeSeconds, 10);
  assertClose(world.goldenMeanStreak, 10);
  assert.equal(world.clockTicking, true);
});

for (const x of [0.25, -0.25]) {
  test('clock pauses while drifting and resumes on return (x = ' + x + ')', () => {
    const world = createWorld();
    let playtime = 0;
    let streak = 0;
    const checkEachStep = () => {
      assertClose(world.playtimeSeconds - playtime, world.isGoldenMean ? DT : 0, 1e-9, 'clock delta');
      assert.equal(world.clockTicking, world.isGoldenMean);
      streak = world.isGoldenMean ? streak + DT : 0;
      assertClose(world.goldenMeanStreak, streak, 1e-9, 'streak');
      playtime = world.playtimeSeconds;
    };

    const item = Physics.placeObject(world, 'medium', x);
    run(world, 30, checkEachStep);
    assert.equal(world.zone, x > 0 ? 'overachievers' : 'slackers');

    const paused = world.playtimeSeconds;
    assert.ok(paused > 0 && paused < 30);
    run(world, 5, checkEachStep);
    assert.equal(world.playtimeSeconds, paused);
    assert.equal(world.clockTicking, false);
    assert.equal(world.goldenMeanStreak, 0);

    Physics.removeObject(world, item.id);
    run(world, 30, checkEachStep);
    assert.ok(world.playtimeSeconds > paused);
    const resumed = world.playtimeSeconds;
    run(world, 5, checkEachStep);
    assertClose(world.playtimeSeconds - resumed, 5);
    assert.ok(world.goldenMeanStreak < world.playtimeSeconds, 'streak restarted after drifting');
  });
}

test('resetWorld clears the streak but keeps earned playtime', () => {
  const world = createWorld();
  run(world, 2);
  Physics.resetWorld(world);
  assert.equal(world.goldenMeanStreak, 0);
  assertClose(world.playtimeSeconds, 2);
});

// -----------------------------------------------------------------------------
// Zen no-fail clamp
// -----------------------------------------------------------------------------
for (const side of ['right', 'left']) {
  test('noFail mode never triggers soft reset under extreme ' + side + ' imbalance', () => {
    const sign = side === 'right' ? 1 : -1;
    const cap = TIP * Config.ZEN.MAX_TILT_FRACTION;

    const zen = createWorld();
    zen.noFail = true;
    zen.noFailFraction = Config.ZEN.MAX_TILT_FRACTION;
    for (let i = 0; i < 4; i++) {
      Physics.placeObject(zen, 'heavy', sign * 0.92);
    }

    let sawResetEvent = false;
    run(zen, 8, () => {
      if (zen.stepEvents.some((e) => e.type === 'soft_reset')) {
        sawResetEvent = true;
      }
      assert.equal(zen.mode, 'active');
      assert.equal(zen.softResetCount, 0);
      assert.ok(Math.abs(zen.theta) <= cap + 1e-9, 'theta exceeded Zen cap: ' + zen.theta);
    });
    assert.equal(sawResetEvent, false);
    assertClose(zen.theta, sign * cap, 1e-6, 'zen beam held at cap');
    assert.equal(zen.omega, 0, 'outward angular velocity zeroed at cap');

    // Without noFail, the exact same load tips into a soft reset
    const arcade = createWorld();
    for (let i = 0; i < 4; i++) {
      Physics.placeObject(arcade, 'heavy', sign * 0.92);
    }
    stepUntil(arcade, () => arcade.softResetCount > 0, 5);
  });
}

// -----------------------------------------------------------------------------
// file:// compatibility
// -----------------------------------------------------------------------------

// Drops comments and string contents so that only real code is searched.
// Does not parse regex literals; template literals are searched as written.
function codeOnly(source) {
  const tokens = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\[\s\S]|[^'\\\n])*'|"(?:\\[\s\S]|[^"\\\n])*"|`(?:\\[\s\S]|[^`\\])*`/g;
  return source.replace(tokens, (token) => {
    if (token[0] === '/') {
      return ' ';
    }
    return token[0] === '`' ? token : "''";
  });
}

function findViolations(source) {
  const found = [];
  try {
    new vm.Script(source); // static import/export is a syntax error in a classic script
  } catch (err) {
    found.push('not a classic script: ' + err.message);
  }
  const code = codeOnly(source);
  if (/(?<![\w$.])(import|export)(?![\w$])/.test(code)) {
    found.push('import/export');
  }
  if (/(?<![\w$])fetch\s*\(/.test(code)) {
    found.push('fetch()');
  }
  return found;
}

test('the file:// checker catches violations and ignores comments and strings', () => {
  const bad = [
    "import a from './a.js';",
    'export const a = 1;',
    "import('./a.js');",
    "fetch('data.json');",
    "window.fetch ('data.json');",
    "var u = 'http://x'; fetch(u);"
  ];
  for (const source of bad) {
    assert.notDeepEqual(findViolations(source), [], source);
  }
  const good = "// no fetch() or import here\n/* export */ var s = 'import fetch()'; var important = 1;";
  assert.deepEqual(findViolations(good), []);
});

const jsFiles = fs.readdirSync(path.join(ROOT, 'js'))
  .filter((name) => name.endsWith('.js'))
  .map((name) => 'js/' + name);

for (const file of jsFiles) {
  test(file + ' is a classic script with no import/export/fetch()', () => {
    const source = read(file);
    assert.deepEqual(findViolations(source), []);
    assert.doesNotMatch(source, /type\s*=\s*['"]module['"]|['"]type['"]\s*,\s*['"]module['"]/);
  });
}

test('index.html loads every js file with a plain relative <script src>', () => {
  const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
  assert.doesNotMatch(html, /\bmodule(preload)?\b\s*["'>]|\bimportmap\b/i);

  const tags = Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi));
  assert.equal(tags.length, (html.match(/<script\b/gi) || []).length, 'unclosed script tag');

  const sources = tags.map(([tag, attributes, body]) => {
    const match = /^\s*src="([^"]+)"\s*$/.exec(attributes);
    assert.ok(match, 'script tag must carry only a src attribute: ' + tag);
    assert.equal(body.trim(), '', 'no inline script');
    const src = match[1];
    assert.doesNotMatch(src, /^([a-z]+:|\/)/i, 'src must be relative: ' + src);
    assert.ok(fs.existsSync(path.join(ROOT, src)), 'missing file: ' + src);
    return src;
  });

  assert.deepEqual([...sources].sort(), [...jsFiles].sort(), 'each js file loaded exactly once');
  assert.equal(sources[0], 'js/config.js');
  assert.equal(sources[sources.length - 1], 'js/main.js');
  assert.ok(sources.indexOf('js/data.js') < sources.indexOf('js/hud.js'));
});
