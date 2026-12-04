'use strict';

// Run from the project folder:  node tests/task_sides.test.js
// Play tasks only left of the centre line, work tasks only right of it.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const context = vm.createContext({});
for (const file of ['js/config.js', 'js/data.js', 'js/physics.js', 'js/crowd.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
}
const { Config, Data, Crowd } = context.Mediocrity;
const { IDLE, POSING, SPARRING, USING, STANDING } = Crowd.STATES;
const { FUN, WORK } = Config.SIDES;
const STEP = Config.LOOP.FIXED_DT;
const CENTRE = Config.CROWD.CENTRE_LINE_X;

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

// The side a figure's current task belongs to; null if it is not doing one
function taskOf(f) {
  if (f.state === POSING && f.pose === 'action') return f.activity.side;
  if (f.state === POSING && Config.CROWD.ANIMATED.includes(f.pose)) return FUN;
  if (f.state === SPARRING && f.spar.ready) return FUN;
  if (f.state === USING && f.use.kind === 'read') return FUN;
  return null;
}

function assertSides(crowd) {
  for (const f of crowd.figures) {
    const side = taskOf(f);
    if (!side) continue;
    const what = f.state + ' ' + (f.pose === 'action' ? f.activity.name : f.pose || '') + ' at ' + f.x;
    assert.ok(side === FUN ? f.x < CENTRE : f.x > CENTRE, what);
    const span = Crowd.getActionSpan(f);
    assert.ok(side === FUN ? span[1] <= CENTRE + 1e-9 : span[0] >= CENTRE - 1e-9, what);
    if (f.pose === 'action') assert.ok(Data.getActivities(side).includes(f.activity), what);
  }
}

for (const seed of [1, 2, 3]) {
  test('ten minutes: no task happens on the wrong side (seed ' + seed + ')', () => {
    const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(seed) }));
    // A small item on each half, so reading is on offer on both
    const radius = Config.CROWD.SMALL_ITEM_MAX_RADIUS;
    const items = [{ id: 1, x: -0.45, radius, mass: 50 }, { id: 2, x: 0.45, radius, mass: 50 }];
    for (let i = 0; i < Math.round(600 / STEP); i++) {
      Crowd.update(crowd, STEP, 0, items);
      assertSides(crowd);
    }
    const done = Object.keys(crowd.stats.actions);
    for (const list of [Data.FUN, Data.WORK]) {
      assert.ok(list.some((a) => done.includes(a.name)), done.join());
    }
  });
}

// Play forced by the routine: it starts on the left and never on the right
const smallItem = (x) => [{ id: 1, x, radius: Config.CROWD.SMALL_ITEM_MAX_RADIUS, mass: 1 }];
for (const [name, weight, xs] of [
  ['yoga', 'yoga', [0.3]],
  ['meditate', 'meditate', [0.3]],
  ['dance', 'dance', [0.3]],
  ['spar', 'spar', [0.3, 0.6]],
  ['read', 'item', [0.1]]
]) {
  test(name + ' starts on the left and never on the right', () => {
    const { ROUTINE_WEIGHTS, ITEM_USES } = Config.CROWD;
    Object.assign(Config.CROWD, { ROUTINE_WEIGHTS: { [weight]: 1 }, ITEM_USES: { small: ['read'], medium: ['read'], large: ['read'] } });
    try {
      for (const mirror of [1, -1]) {
        const crowd = Crowd.createCrowd({ rng: seeded(8), waves: false });
        // Others stay put on the far side, so walks may start
        for (const at of [0.8, 0.7, 0.6, 0.5]) Crowd.spawn(crowd, { x: -at * mirror, state: STANDING });
        // A far pair for the director to have talk, leaving the players be
        if (name === 'spar') for (const at of [0.3, 0.25]) Crowd.spawn(crowd, { x: -at * mirror, state: IDLE });
        const players = xs.map((at) => Crowd.spawn(crowd, { x: at * mirror, state: IDLE }));
        const items = name === 'read' ? smallItem(0.45 * mirror) : [];
        let played = false;
        for (let i = 0; i < Math.round(30 / STEP); i++) {
          Crowd.update(crowd, STEP, 0, items);
          assertSides(crowd);
          played = played || players.some((f) => taskOf(f) === FUN);
        }
        assert.equal(played, mirror === -1);
      }
    } finally {
      Object.assign(Config.CROWD, { ROUTINE_WEIGHTS, ITEM_USES });
    }
  });
}

// A figure that spawned on one side and has since crossed to the other
for (const [from, x, side] of [[-0.5, 0.5, WORK], [0.5, -0.5, FUN]]) {
  test('a figure that has crossed to ' + x + ' picks a ' + side + ' action', () => {
    const { ROUTINE_WEIGHTS } = Config.CROWD;
    Config.CROWD.ROUTINE_WEIGHTS = { act: 1 };
    try {
      const crowd = Crowd.createCrowd({ rng: seeded(4), waves: false });
      for (const at of [-0.9, -0.8, 0.8, 0.9]) Crowd.spawn(crowd, { x: at, state: STANDING });
      const figure = Crowd.spawn(crowd, { x: from, state: IDLE });
      Object.assign(figure, { x, routineTime: 0 });
      for (let i = 0; i < Math.round(30 / STEP) && figure.pose !== 'action'; i++) {
        Crowd.update(crowd, STEP, 0, []);
      }
      assert.equal(figure.pose, 'action');
      assert.equal(figure.activity.side, side);
      assert.equal(figure.crowdSide, side);
      assertSides(crowd);
    } finally {
      Config.CROWD.ROUTINE_WEIGHTS = ROUTINE_WEIGHTS;
    }
  });
}
