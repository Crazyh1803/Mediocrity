'use strict';

// Run from the project folder:  node tests/actions.test.js
// Side actions: the lists, their drawings, no overlap, and use of the plank.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadGame() {
  const context = vm.createContext({});
  for (const file of ['js/config.js', 'js/data.js', 'js/physics.js', 'js/crowd.js', 'js/renderer.js']) {
    const filename = path.join(ROOT, file);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  }
  return context.Mediocrity;
}

const { Config, Data, Crowd, Renderer } = loadGame();
const { IDLE, POSING } = Crowd.STATES;
const STEP = Config.LOOP.FIXED_DT;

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

// A canvas context that records the points drawn
function recorder() {
  const points = [];
  const target = {
    points,
    moveTo: (x, y) => points.push([x, y]),
    lineTo: (x, y) => points.push([x, y]),
    arc: (x, y, r) => points.push([x - r, y], [x + r, y])
  };
  return new Proxy(target, {
    get: (t, key) => (key in t ? t[key] : () => {}),
    set: () => true
  });
}

const LAYOUT = { beamLength: 800, beamHalfLength: 400, fulcrumX: 500, fulcrumY: 400, beamThickness: 20,
  groundY: 520, scale: 1, width: 1000, height: 700 };

function draw(figure, elapsed) {
  const ctx = recorder();
  Renderer.drawCrowd(ctx, LAYOUT, { theta: 0, crowd: [figure] }, { ink: '#000', oatmeal: '#fff' }, elapsed);
  return ctx.points;
}

test('each side has 20 actions with unique names', () => {
  assert.equal(Data.WORK.length, 20);
  assert.equal(Data.FUN.length, 20);
  const names = [...Data.WORK, ...Data.FUN].map((a) => a.name);
  assert.equal(new Set(names).size, 40);
});

test('the notes list the same actions as the data', () => {
  for (const [file, list] of [['notes/work_activities.md', Data.WORK], ['notes/fun_activities.md', Data.FUN]]) {
    const names = fs.readFileSync(path.join(ROOT, file), 'utf8').split(/\r?\n/)
      .filter((row) => row.includes('|')).map((row) => row.split('|')[0].trim());
    assert.deepEqual(names, Array.from(list, (a) => a.name));
  }
});

test('every action draws something of its own, with finite points', () => {
  const standing = JSON.stringify(draw({ id: 1, x: 0, direction: 1, state: POSING, pose: 'stand' }, 1));
  const seen = new Set();
  for (const activity of [...Data.WORK, ...Data.FUN]) {
    const figure = { id: 1, x: 0, direction: 1, state: POSING, pose: 'action', activity };
    for (const elapsed of [0, 0.4, 1.3, 2.9]) {
      const points = draw(figure, elapsed);
      assert.ok(points.length > 0 && points.every((p) => p.every(Number.isFinite)), activity.name);
    }
    const drawn = JSON.stringify(draw(figure, 1));
    assert.notEqual(drawn, standing, activity.name);
    seen.add(drawn);
  }
  assert.equal(seen.size, 40);
});

test('a figure just standing is not drawn doing its action', () => {
  const activity = Data.WORK[0];
  const idle = { id: 1, x: 0, direction: 1, state: IDLE, activity };
  assert.deepEqual(draw(idle, 1), draw({ ...idle, activity: null }, 1));
});

// Runs fn with only 'act' in the routine, acting on the spot where possible
function onlyActing(fn) {
  const { ROUTINE_WEIGHTS, ACTION_WALK_CHANCE } = Config.CROWD;
  Object.assign(Config.CROWD, { ROUTINE_WEIGHTS: { act: 1 }, ACTION_WALK_CHANCE: 0 });
  try {
    fn();
  } finally {
    Object.assign(Config.CROWD, { ROUTINE_WEIGHTS, ACTION_WALK_CHANCE });
  }
}

// One idle figure at 0.31, ready to act, among bystanders who just stand
function readyToAct() {
  const crowd = Crowd.createCrowd({ rng: seeded(2), waves: false });
  for (const x of [-0.7, -0.6, -0.5, -0.4]) Crowd.spawn(crowd, { x, state: Crowd.STATES.STANDING });
  const figure = Crowd.spawn(crowd, { x: 0.31, state: IDLE });
  figure.routineTime = 0;
  return { crowd, figure };
}

test('an action may start over a figure that is just standing', () => {
  onlyActing(() => {
    const { crowd, figure } = readyToAct();
    Crowd.spawn(crowd, { x: 0.3, state: Crowd.STATES.STANDING });
    Crowd.update(crowd, STEP, 0, []);
    assert.equal(figure.pose, 'action');
    assert.equal(figure.x, 0.31);
  });
});

test('an action does not start on top of another: the figure walks to room elsewhere', () => {
  onlyActing(() => {
    const { crowd, figure } = readyToAct();
    // Busy leaning on an item, so the director cannot call it away
    const busy = Crowd.spawn(crowd, { x: 0.3, state: Crowd.STATES.USING });
    Object.assign(busy, { use: { objectId: 1, kind: 'lean' }, poseTime: 1000 });
    const items = [{ id: 1, x: -0.9, radius: 0.06, mass: 1 }];
    Crowd.update(crowd, STEP, 0, items);
    assert.equal(figure.state, Crowd.STATES.STROLLING);
    assert.equal(figure.plan.kind, 'act');
    for (let i = 0; i < Math.round(30 / STEP) && figure.pose !== 'action'; i++) {
      Crowd.update(crowd, STEP, 0, items);
    }
    assert.equal(figure.pose, 'action');
    const a = Crowd.getActionSpan(busy);
    const b = Crowd.getActionSpan(figure);
    assert.ok(a[1] <= b[0] + 1e-9 || b[1] <= a[0] + 1e-9, a + ' / ' + b);
  });
});

for (const seed of [1, 2, 3]) {
  test('ten minutes: no actions overlap, the whole plank is used, many actions seen (seed ' + seed + ')', () => {
    const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(seed) }));
    let lowest = 0;
    let highest = 0;
    for (let i = 0; i < Math.round(600 / STEP); i++) {
      Crowd.update(crowd, STEP, 0, []);
      const spans = [];
      for (const f of crowd.figures) {
        if (f.state === POSING && f.pose === 'action') {
          assert.ok((f.crowdSide === Config.SIDES.WORK ? Data.WORK : Data.FUN).includes(f.activity));
          lowest = Math.min(lowest, f.x);
          highest = Math.max(highest, f.x);
        }
        // Only figures actually doing something; sword partners share a span
        if (f.state === 'strolling' || f.offBeam || f.state === 'leaving') continue;
        const span = Crowd.getActionSpan(f);
        if (span) spans.push({ f, span });
      }
      for (let a = 0; a < spans.length; a++) {
        for (let b = a + 1; b < spans.length; b++) {
          const p = spans[a];
          const q = spans[b];
          const together = (p.f.talk && q.f.talk && p.f.talk.groupId === q.f.talk.groupId) ||
            (p.f.spar && p.f.spar.partnerId === q.f.id);
          if (!together) {
            assert.ok(p.span[1] <= q.span[0] + 1e-6 || q.span[1] <= p.span[0] + 1e-6,
              p.f.state + ' ' + p.span + ' / ' + q.f.state + ' ' + q.span);
          }
        }
      }
    }
    assert.ok(lowest < -0.7 && highest > 0.7, lowest + ' to ' + highest);
    assert.ok(Object.keys(crowd.stats.actions).length >= 25, Object.keys(crowd.stats.actions).join());
  });
}
