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

const { Config, Crowd } = loadGame();
const { IDLE, WALKING, STROLLING, POSING, TALKING, SPARRING, USING, JUMPING, STANDING, LEAVING } = Crowd.STATES;
const SETTINGS = Config.CROWD;
const STEP = Config.LOOP.FIXED_DT;
const TIERS = Config.WEIGHT_TIERS;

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
  return Crowd.createCrowd({ rng: () => 0.5, waves: false, ...options });
}

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' != ' + expected);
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

// An item lying on the plank, as main.js hands it to the crowd
function item(id, tier, x) {
  return { id, x, radius: TIERS[tier].radiusNorm, mass: TIERS[tier].mass };
}

// Steps the crowd for up to `seconds`, until done() is true; returns the time
// taken, or Infinity. Pick-ups take an item off the list given to the crowd,
// as main.js does; removals forget it
function runUntil(crowd, seconds, done, items = [], theta = 0) {
  const carried = new Set();
  for (let i = 1; i <= Math.round(seconds / STEP); i++) {
    Crowd.update(crowd, STEP, theta, items.filter((it) => !carried.has(it.id)));
    for (const evt of crowd.events) {
      if (evt.type === 'pickup') carried.add(evt.objectId);
      if (evt.type === 'remove') {
        const at = items.findIndex((it) => it.id === evt.objectId);
        if (at !== -1) items.splice(at, 1);
      }
    }
    if (done()) {
      return i * STEP;
    }
  }
  return Infinity;
}

function torqueOf(crowd) {
  return Crowd.getTotalMass(crowd) * Crowd.getCenterOfMass(crowd);
}

// A busy crowd of residents spread over the plank, idle and ready
function residents(crowd, xs) {
  return xs.map((x) => Crowd.spawn(crowd, { x, state: IDLE }));
}

// ---------------------------------------------------------------------------
// Start, arrivals and leaving
// ---------------------------------------------------------------------------

test('the game starts with a few residents on each half of the plank, balanced', () => {
  const crowd = Crowd.populateSides(steadyCrowd());
  const n = SETTINGS.SIZE_PER_SIDE;
  assert.equal(crowd.figures.length, 2 * n);
  for (const f of crowd.figures) {
    assert.equal(f.side, Crowd.SIDES.PLANK);
    assert.equal(f.offBeam, false);
    assert.equal(f.state, IDLE);
    assert.ok(Math.abs(f.x) <= SETTINGS.SPOT_LIMIT);
    assert.equal(f.direction, f.x < 0 ? 1 : -1, 'faces the centre');
  }
  assert.equal(crowd.figures.filter((f) => f.x < 0).length, n);
  near(torqueOf(crowd), 0);
});

test('commuters fade in at the centre and settle on a free spot on the plank', () => {
  withCrowdConfig({ PASS_THROUGH_CHANCE: 0 }, () => {
    const crowd = Crowd.createCrowd({ rng: seeded(4) });
    crowd.timeToNextWave = 0;
    Crowd.update(crowd, STEP, 0, []);
    const first = crowd.figures[0];
    assert.ok(first, 'a commuter came');
    assert.ok(Math.abs(first.x) < 0.05);
    assert.ok(first.alpha < 1, 'fading in');
    assert.equal(first.state, STROLLING);

    // The whole wave is out within a couple of seconds
    runUntil(crowd, 2.5, () => false);
    const wave = crowd.figures.slice();
    assert.ok(wave.length >= SETTINGS.WAVE_SIZE_MIN);
    const settled = new Map();
    runUntil(crowd, 20, () => {
      for (const f of wave) {
        if (!settled.has(f.id) && f.state !== STROLLING) {
          settled.set(f.id, { x: f.x, side: f.side, alpha: f.alpha });
        }
      }
      return settled.size === wave.length;
    });
    assert.equal(settled.size, wave.length);
    for (const at of settled.values()) {
      assert.equal(at.side, Crowd.SIDES.PLANK);
      assert.ok(Math.abs(at.x) <= SETTINGS.SPOT_LIMIT + 1e-9);
      assert.equal(at.alpha, 1);
    }
    assert.ok(crowd.stats.arrivals >= wave.length);
  });
});

test('waves only come while the plank has room', () => {
  const crowd = Crowd.createCrowd({ rng: seeded(5) });
  residents(crowd, [-0.8, -0.6, -0.4, -0.2, 0.2, 0.4, 0.6, 0.8, -0.1, 0.1]);
  assert.equal(crowd.figures.length, SETTINGS.MAX_FIGURES);
  crowd.timeToNextWave = 0;
  Crowd.update(crowd, STEP, 0, []);
  assert.equal(crowd.pending.length, 0);
  assert.ok(crowd.figures.length <= SETTINGS.MAX_FIGURES);
});

test('a resident leaving walks off its end, fading away, and is gone', () => {
  const crowd = steadyCrowd();
  const figure = Crowd.spawn(crowd, { x: 0.95, direction: 1, state: LEAVING });
  let lastAlpha = 1;
  let faded = false;
  const time = runUntil(crowd, 10, () => {
    if (crowd.figures.includes(figure)) {
      assert.ok(figure.alpha <= lastAlpha + 1e-12, 'only fades');
      if (figure.offBeam) faded = faded || figure.alpha < 1;
      if (!figure.offBeam) assert.equal(figure.alpha, 1);
      lastAlpha = figure.alpha;
    }
    return !crowd.figures.includes(figure);
  });
  assert.ok(Number.isFinite(time));
  assert.ok(faded);
  assert.ok(lastAlpha < 0.3, 'nearly faded out before going');
});

test('a resident jumping off the plank fades out in the air and is gone on landing', () => {
  withCrowdConfig({ JUMP_CHANCE: 1 }, () => {
    const crowd = Crowd.createCrowd({ rng: () => 0.1, waves: false });
    const figure = Crowd.spawn(crowd, { x: 0.7, direction: 1, state: STROLLING });
    Object.assign(figure, { targetX: 1, plan: { kind: 'exit', jump: true } });
    runUntil(crowd, 10, () => figure.state === JUMPING);
    assert.equal(figure.state, JUMPING);
    assert.ok(figure.x < 1, 'takes off from the plank');
    const alphas = [];
    runUntil(crowd, 10, () => {
      if (crowd.figures.includes(figure)) alphas.push(figure.alpha);
      return !crowd.figures.includes(figure);
    });
    assert.ok(!crowd.figures.includes(figure));
    assert.ok(alphas.length > 3);
    for (let i = 1; i < alphas.length; i++) assert.ok(alphas[i] <= alphas[i - 1]);
    assert.ok(alphas[alphas.length - 1] < 0.2);
    assert.equal(crowd.stats.jumps, 1);
  });
});

test('residents only leave while more than MIN_FIGURES are on the plank', () => {
  withCrowdConfig({ ROUTINE_WEIGHTS: { leave: 1 } }, () => {
    const few = Crowd.createCrowd({ rng: seeded(6), waves: false });
    residents(few, [-0.6, -0.3, 0.3, 0.6]);
    runUntil(few, 30, () => false);
    assert.equal(few.figures.length, 4);
    assert.equal(few.stats.leaves, 0);

    const many = Crowd.createCrowd({ rng: seeded(6), waves: false });
    residents(many, [-0.8, -0.6, -0.4, -0.2, 0.2, 0.4, 0.6, 0.8, 0.0]);
    runUntil(many, 60, () => false);
    assert.equal(many.figures.length, SETTINGS.MIN_FIGURES);
  });
});

// ---------------------------------------------------------------------------
// Activities
// ---------------------------------------------------------------------------

for (const name of ['yoga', 'meditate', 'dance']) {
  test('a resident can ' + name + ' in place, then is idle again', () => {
    withCrowdConfig({ ROUTINE_WEIGHTS: { [name]: 1 } }, () => {
      const crowd = Crowd.createCrowd({ rng: seeded(7), waves: false });
      const [figure] = residents(crowd, [-0.3]); // Play: left side only
      runUntil(crowd, 10, () => figure.state === POSING);
      assert.equal(figure.pose, name);
      const x = figure.x;
      const range = SETTINGS.ACTIVITY_SEC[name];
      const held = runUntil(crowd, range[1] + 1, () => figure.state !== POSING);
      assert.ok(held <= range[1] + STEP && held >= range[0] - 0.1, 'held ' + held);
      assert.equal(figure.x, x);
      assert.equal(crowd.stats.activities[name], 1);
    });
  });
}

test('two residents sword fight, facing each other a sword apart, then part', () => {
  withCrowdConfig({ ROUTINE_WEIGHTS: { spar: 1 } }, () => {
    const crowd = Crowd.createCrowd({ rng: seeded(8), waves: false });
    // Others stay put so a walk may start
    const still = residents(crowd, [0.8, 0.7, 0.6, 0.5]);
    still.forEach((f) => { f.state = STANDING; });
    // A pair right beside each other: the director has them talk first
    residents(crowd, [0.3, 0.25]);
    const [a, b] = residents(crowd, [-0.3, -0.6]); // Play: left side only
    runUntil(crowd, 30, () => a.state === SPARRING && b.state === SPARRING &&
      a.spar.ready && b.spar.ready);
    assert.ok(a.spar && b.spar && a.spar.ready, 'they fought');
    near(Math.abs(a.x - b.x), SETTINGS.SPAR_GAP, 1e-6);
    assert.equal(a.direction, b.x > a.x ? 1 : -1);
    assert.equal(b.direction, -a.direction);
    assert.notEqual(a.spar.lead, b.spar.lead);
    assert.equal(crowd.stats.spars, 1);
    runUntil(crowd, SETTINGS.ACTIVITY_SEC.spar[1] + 1, () => a.state !== SPARRING);
    assert.notEqual(a.state, SPARRING);
    assert.notEqual(b.state, SPARRING);
  });
});

test('residents gather in groups of 2-3 on the plank and take turns speaking', () => {
  const crowd = Crowd.createCrowd({ rng: seeded(9), waves: false });
  residents(crowd, [-0.8, -0.55, -0.3, 0.05, 0.3, 0.55, 0.8]);
  runUntil(crowd, 20, () => Crowd.getTalkingGroups(crowd).length > 0);
  const [group] = Crowd.getTalkingGroups(crowd);
  assert.ok(group, 'a group is talking');
  const talkers = crowd.figures.filter((f) => f.state === TALKING && f.talk.groupId === group.id);
  assert.ok(talkers.length >= 2 && talkers.length <= 3);
  assert.equal(talkers.filter((f) => f.talk.speaking).length, 1);
  for (const f of talkers) assert.equal(f.side, Crowd.SIDES.PLANK);
  const speakers = new Set();
  runUntil(crowd, 8, () => {
    talkers.forEach((f) => { if (f.talk && f.talk.speaking) speakers.add(f.id); });
    return false;
  });
  assert.ok(speakers.size >= 2, 'turns are taken');
});

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

// One resident and an item; ITEM_USES narrowed to the use given
function useOne(tier, kind, seed = 10) {
  const uses = { small: [kind], medium: [kind], large: [kind] };
  return withCrowdConfig({ ROUTINE_WEIGHTS: { item: 1 }, ITEM_USES: uses }, () => {
    const crowd = Crowd.createCrowd({ rng: seeded(seed), waves: false });
    const still = residents(crowd, [-0.85, -0.75, -0.65, -0.55]);
    still.forEach((f) => { f.state = STANDING; });
    // Reading is play, so its item lies on the left
    const mirror = kind === 'read' ? -1 : 1;
    const [figure] = residents(crowd, [0.1 * mirror]);
    const thing = item(50, tier, 0.45 * mirror);
    const lifts = [];
    runUntil(crowd, 30, () => {
      lifts.push(figure.lift || 0);
      return figure.state === USING;
    }, [thing]);
    return { crowd, figure, thing, lifts };
  });
}

test('nobody swims in the coffee mug: it is only leaned on', () => {
  assert.deepEqual(Array.from(SETTINGS.ITEM_USES.medium), ['lean', 'sip']);
  assert.deepEqual(Array.from(Crowd.ON_ITEM_USES), ['sit-on']);
});

test('a resident sits on top of the book, hopping up', () => {
  const { figure, thing, lifts } = useOne('heavy', 'sit-on');
  assert.equal(figure.state, USING);
  assert.equal(figure.use.kind, 'sit-on');
  assert.equal(figure.x, thing.x);
  assert.ok(Math.max(...lifts) > 0, 'hops up');
});

for (const [tier, kind] of [['light', 'read'], ['medium', 'lean'], ['heavy', 'lean']]) {
  test('a resident can ' + kind + ' beside a ' + tier + ' item, facing it', () => {
    const { figure, thing } = useOne(tier, kind);
    assert.equal(figure.state, USING);
    assert.equal(figure.use.kind, kind);
    near(Math.abs(figure.x - thing.x), thing.radius + SETTINGS.LEAN_REACH, 1e-6);
    assert.equal(figure.direction, thing.x > figure.x ? 1 : -1);
  });
}

test('a sitter is done after a while and hops down beside the book', () => {
  const { crowd, figure, thing } = useOne('heavy', 'sit-on');
  const lifts = [];
  runUntil(crowd, SETTINGS.ACTIVITY_SEC.item[1] + 5, () => {
    lifts.push(figure.lift || 0);
    return figure.state === IDLE;
  }, [thing]);
  assert.equal(figure.state, IDLE);
  assert.ok(Math.abs(figure.x - thing.x) >= thing.radius + SETTINGS.SPOT_ITEM_GAP - 1e-9);
  assert.ok(figure.use === undefined);
});

test('one user per item', () => {
  withCrowdConfig({ ROUTINE_WEIGHTS: { item: 1 } }, () => {
    const crowd = Crowd.createCrowd({ rng: seeded(11), waves: false });
    residents(crowd, [-0.8, -0.6, -0.4, 0.1, 0.2, 0.7]);
    const things = [item(60, 'medium', 0.45)];
    runUntil(crowd, 20, () => false, things);
    const users = crowd.figures.filter((f) => f.use || (f.plan && f.plan.kind === 'use'));
    assert.ok(users.length <= 1);
  });
});

test('an item lying on the plank gets used within ITEM_MAX_GAP_SEC, whatever the routine', () => {
  withCrowdConfig({ ROUTINE_WEIGHTS: { look: 1 } }, () => {
    const crowd = Crowd.createCrowd({ rng: seeded(12), waves: false });
    residents(crowd, [-0.8, -0.55, -0.3, 0.05, 0.3, 0.55, 0.8]);
    crowd.sinceItem = SETTINGS.ITEM_MAX_GAP_SEC + 1;
    const time = runUntil(crowd, 30, () => crowd.stats.uses > 0, [item(70, 'heavy', -0.1)]);
    assert.ok(time < 30, 'nobody used the book');
  });
});

test('a resident picks an item up and carries it off the plank, fading away with it', () => {
  withCrowdConfig({ ROUTINE_WEIGHTS: { carry: 1 } }, () => {
    const crowd = Crowd.createCrowd({ rng: seeded(13), waves: false });
    // Balanced bystanders, so they do not tip the scales themselves
    const still = residents(crowd, [-0.85, -0.75, 0.75, 0.85]);
    still.forEach((f) => { f.state = STANDING; });
    residents(crowd, [0.2]);
    // A balanced pair: taking one off its near end stays safe
    const things = [item(80, 'light', 0.6), item(81, 'light', -0.6)];
    let pickup = null;
    let carrier = null;
    let removed = null;
    let fading = false;
    runUntil(crowd, 60, () => {
      for (const evt of crowd.events) {
        if (evt.type === 'pickup') {
          pickup = evt;
          carrier = crowd.figures.find((f) => f.id === evt.figureId);
        }
        if (evt.type === 'remove') removed = evt;
      }
      if (carrier && crowd.figures.includes(carrier) && carrier.offBeam) {
        fading = fading || carrier.alpha < 1;
        assert.ok(carrier.carry, 'still holds it');
      }
      return removed !== null;
    }, things);
    assert.ok(pickup, 'nobody picked anything up');
    assert.ok(removed, 'the carrier never left');
    assert.equal(removed.objectId, pickup.objectId);
    assert.equal(removed.figureId, carrier.id);
    assert.ok(!crowd.figures.includes(carrier));
    assert.ok(fading);
    assert.equal(crowd.stats.carries, 1);
    assert.equal(crowd.stats.removals, 1);
  });
});

test('nobody picks up an item if carrying it off would tip the beam', () => {
  withCrowdConfig({ ROUTINE_WEIGHTS: { carry: 1 } }, () => {
    const crowd = Crowd.createCrowd({ rng: seeded(14), waves: false });
    residents(crowd, [-0.8, -0.6, -0.4, 0.1, 0.3]);
    crowd.sinceCarry = 1000;
    // Its weight alone at either plank end tips the beam
    const heavy = item(90, 'heavy', 0.3);
    assert.equal(Crowd.hasCarryOption(crowd, [heavy]), false);
    runUntil(crowd, 30, () => crowd.stats.carries > 0, [heavy]);
    assert.equal(crowd.stats.carries, 0);
  });
});

test('isCarrySafe checks the whole trip, including the plank end', () => {
  const crowd = steadyCrowd();
  const figure = Crowd.spawn(crowd, { x: 0, state: IDLE });
  const light = item(1, 'light', 0.5);
  const limit = Config.PHYSICS.TIPPING_POINT_RAD * SETTINGS.CARRY_SAFE_FRACTION * Config.PHYSICS.SPRING_K;
  // Alone at the end it is just past the limit
  assert.ok(light.mass + figure.mass > limit);
  assert.equal(Crowd.isCarrySafe(crowd, figure, light, [light], 0.43, 1), false);
  // Balanced by its pair, it is fine
  const pair = item(2, 'light', -0.5);
  assert.equal(Crowd.isCarrySafe(crowd, figure, light, [light, pair], 0.43, 1), true);
});

test('walkers hop over items in their way, and stand clear of them', () => {
  const crowd = steadyCrowd();
  const figure = Crowd.spawn(crowd, { x: -0.5, state: IDLE });
  figure.state = STROLLING;
  figure.targetX = 0.5;
  figure.plan = { kind: 'stroll' };
  const things = [item(1, 'light', -0.2), item(2, 'heavy', 0.2)];
  const peaks = [];
  let peak = 0;
  runUntil(crowd, 20, () => {
    if (figure.lift > 0) {
      peak = Math.max(peak, figure.lift);
    } else if (peak > 0) {
      peaks.push(peak);
      peak = 0;
    }
    return figure.state !== STROLLING;
  }, things);
  assert.equal(peaks.length, 2, 'hopped both');
  assert.ok(peaks[1] > peaks[0], 'higher over the bigger item');
  assert.equal(figure.lift, undefined);
});

test('a resident an item lands on steps aside', () => {
  const crowd = Crowd.createCrowd({ rng: seeded(15), waves: false });
  // Enough others stay put for it to walk
  residents(crowd, [-0.85, -0.75, -0.65, -0.55]).forEach((f) => { f.state = STANDING; });
  const [figure] = residents(crowd, [0.3]);
  figure.state = POSING;
  figure.pose = 'arms-folded';
  figure.poseTime = 100;
  const book = item(1, 'heavy', 0.31);
  runUntil(crowd, 15, () => figure.state !== STROLLING &&
    Math.abs(figure.x - book.x) >= book.radius + SETTINGS.SPOT_ITEM_GAP - 1e-9, [book]);
  assert.ok(Math.abs(figure.x - book.x) >= book.radius + SETTINGS.SPOT_ITEM_GAP - 1e-9);
});

test('residents pick balanced spots: the crowd barely tips the beam by itself', () => {
  const crowd = Crowd.createCrowd({ rng: seeded(16) });
  Crowd.populateSides(crowd);
  let worst = 0;
  let sum = 0;
  let n = 0;
  runUntil(crowd, 240, () => {
    const t = Math.abs(torqueOf(crowd));
    worst = Math.max(worst, t);
    sum += t;
    n++;
    return false;
  });
  const tiltDeg = (torque) => torque / Config.PHYSICS.SPRING_K * 180 / Math.PI;
  assert.ok(tiltDeg(sum / n) < 2, 'average tilt ' + tiltDeg(sum / n));
  assert.ok(tiltDeg(worst) < Config.PHYSICS.GOLDEN_MEAN_DEG * 2, 'worst tilt ' + tiltDeg(worst));
});

// ---------------------------------------------------------------------------
// A long run: everyone lives on the plank, and does all sorts
// ---------------------------------------------------------------------------

test('over ten minutes residents live on the plank and do all sorts', () => {
  const crowd = Crowd.createCrowd({ rng: seeded(17) });
  Crowd.populateSides(crowd);
  let nextId = 100;
  // Balanced items, topped up as they are carried off
  const things = [];
  function drop() {
    const pairs = [['light', 0.55], ['medium', 0.3]];
    for (const [tier, x] of pairs) {
      if (!things.some((t) => Math.abs(Math.abs(t.x) - x) < 0.01)) {
        things.push(item(nextId++, tier, x), item(nextId++, tier, -x));
      }
    }
    if (!things.some((t) => t.radius === TIERS.heavy.radiusNorm)) things.push(item(nextId++, 'heavy', 0));
  }
  drop();
  const offPlank = [];
  let t = 0;
  for (let minute = 0; minute < 10; minute++) {
    runUntil(crowd, 60, () => {
      t += STEP;
      for (const f of crowd.figures) {
        if (f.offBeam && f.state !== LEAVING && f.state !== JUMPING && !offPlank.includes(f.id)) {
          offPlank.push(f.id);
        }
      }
      return false;
    }, things);
    drop();
  }
  const s = crowd.stats;
  const summary = JSON.stringify(s);
  assert.deepEqual(offPlank, [], 'only leavers and jumpers go off the plank');
  // Side actions need data.js: see actions.test.js
  assert.ok(s.activities.pose > 0, summary);
  for (const kind of ['sit-on', 'lean', 'read']) {
    assert.ok(s.useKinds[kind] > 0, kind + ' ' + summary);
  }
  assert.ok(s.spars > 0, summary);
  assert.ok(s.talks > 0, summary);
  assert.ok(s.carries > 0 && s.removals > 0, summary);
  assert.ok(s.leaves > 0 && s.arrivals > 0, summary);
  assert.ok(crowd.figures.length <= SETTINGS.MAX_FIGURES);
});

test('walkers spawned by default walk to and fro along the plank', () => {
  const crowd = steadyCrowd();
  const figure = Crowd.spawn(crowd, { x: 0.95, direction: 1 });
  assert.equal(figure.state, WALKING);
  runUntil(crowd, 2, () => false);
  assert.equal(figure.direction, -1);
  assert.ok(Math.abs(figure.x) <= 1);
});

test('the mass readouts count only figures on the plank, not jumpers or leavers past an end', () => {
  const crowd = steadyCrowd();
  Crowd.spawn(crowd, { x: 0.5, state: STANDING });
  Crowd.spawn(crowd, { x: -0.25, state: STANDING });
  Crowd.spawn(crowd, { x: 0.4, state: JUMPING });
  Crowd.spawn(crowd, { x: 1.05, state: LEAVING });
  near(Crowd.getTotalMass(crowd), 2 * SETTINGS.SILHOUETTE_MASS);
  near(Crowd.getCenterOfMass(crowd), 0.125);
});

test('update ignores a bad time step', () => {
  const crowd = steadyCrowd();
  const figure = Crowd.spawn(crowd, { x: 0.2 });
  for (const dt of [0, -1, NaN, Infinity, undefined]) {
    Crowd.update(crowd, dt);
  }
  assert.equal(figure.x, 0.2);
});
