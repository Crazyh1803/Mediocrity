'use strict';

// Run from the project folder:  node tests/pacing.test.js
// The side filter and the scheduler together, over simulated play.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const context = vm.createContext({});
for (const file of ['js/config.js', 'js/data.js', 'js/physics.js', 'js/scheduler.js', 'js/crowd.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
}
const { Config, Data, Crowd, Scheduler } = context.Mediocrity;
const TUNE = Config.SCHEDULER;
const { FUN, WORK } = Config.SIDES;
const { POSING, STROLLING } = Crowd.STATES;
const STEP = Config.LOOP.FIXED_DT;
const CENTRE = Config.CROWD.CENTRE_LINE_X;
const ANIMATION = Scheduler.CHANNELS.ANIMATION;
const CONVERSATION = Scheduler.CHANNELS.CONVERSATION;
const EARLY_SEC = 300;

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

const gaps = (times) => times.slice(1).map((t, i) => t - times[i]);
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test('the play chooser never returns work, and the work chooser never returns play', () => {
  const play = new Set(Array.from(Data.FUN, (a) => a.name));
  const work = new Set(Array.from(Data.WORK, (a) => a.name));
  assert.deepEqual([...play].filter((name) => work.has(name)), []);
  for (const [side, own] of [[FUN, play], [WORK, work]]) {
    const count = Data.getActivities(side).length;
    // One roll in the middle of each entry's share, and both ends of the range
    const rolls = Array.from({ length: count }, (_, i) => (i + 0.5) / count).concat(0, 1 - 1e-12);
    for (const roll of rolls) {
      const activity = Data.pickActivity(side, () => roll);
      assert.equal(activity.side, side, activity.name);
      assert.ok(own.has(activity.name), activity.name);
    }
  }
});

// An action under way or being walked to belongs to the half it happens on
function assertActionSides(crowd) {
  for (const f of crowd.figures) {
    let activity = null;
    let x = f.x;
    if (f.state === POSING && f.pose === 'action') {
      activity = f.activity;
    } else if (f.state === STROLLING && f.plan && f.plan.kind === 'act') {
      activity = f.plan.activity;
      x = f.targetX;
    }
    if (!activity) continue;
    const side = x < CENTRE ? FUN : WORK;
    assert.equal(activity.side, side, activity.name + ' at ' + x);
    assert.ok(Data.getActivities(side).includes(activity), activity.name + ' at ' + x);
  }
}

// Ten minutes of a scheduled crowd, noting when anything starts
function tenMinutes(seed) {
  const scheduler = Scheduler.createScheduler({ rng: seeded(seed + 100) });
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(seed), scheduler }));
  const animations = []; // { time, id }
  const conversations = []; // Times
  for (let i = 0; i < Math.round(600 / STEP); i++) {
    const before = Object.assign({}, scheduler.shown);
    const talks = scheduler.starts[CONVERSATION];
    Crowd.update(crowd, STEP, 0, []);
    assertActionSides(crowd);
    for (const [id, time] of Object.entries(scheduler.shown)) {
      if (before[id] !== time) animations.push({ time, id });
    }
    if (scheduler.starts[CONVERSATION] > talks) conversations.push(scheduler.time);
  }
  assert.equal(animations.length, scheduler.starts[ANIMATION]);
  return { animations, conversations, scheduler };
}

for (const seed of [4, 5, 6]) {
  test('ten scheduled minutes keep to sides, gaps and cooldowns (seed ' + seed + ')', () => {
    const { animations, conversations, scheduler } = tenMinutes(seed);
    const summary = JSON.stringify(animations.map((a) => [Math.round(a.time), a.id]));

    // Both sides got a turn
    assert.ok(scheduler.sides[FUN] > 0 && scheduler.sides[WORK] > 0, summary);

    const between = gaps(animations.map((a) => a.time));
    assert.ok(between.length >= 5, summary);
    assert.ok(Math.min(...between) >= TUNE.ANIMATION.MIN_GAP_SEC - 1e-6, summary);
    assert.ok(mean(between) >= 45 && mean(between) <= 90, mean(between) + ' ' + summary);

    const talk = gaps(conversations);
    assert.ok(Math.min(...talk) >= TUNE.CONVERSATION.MIN_GAP_SEC - 1e-6);
    // Waiting for a free figure may stretch the average, but not past double
    assert.ok(mean(talk) <= 2 * TUNE.CONVERSATION.AVG_GAP_SEC, String(mean(talk)));

    assert.ok(conversations.length > animations.length, conversations.length + ' ' + summary);
    assert.ok(mean(talk) < mean(between), mean(talk) + ' ' + mean(between));

    // In the first five minutes, a repeat only after a full cooldown
    const last = {};
    for (const a of animations.filter((one) => one.time <= EARLY_SEC)) {
      if (a.id in last) {
        assert.ok(a.time - last[a.id] >= TUNE.ANIMATION_COOLDOWN_SEC - 1e-6, summary);
      }
      last[a.id] = a.time;
    }
  });
}

// A natural run may not try to repeat anything, so offer only one animation
test('the only animation on offer still waits out its cooldown in the first five minutes', () => {
  const { ROUTINE_WEIGHTS } = Config.CROWD;
  Config.CROWD.ROUTINE_WEIGHTS = { dance: 1 };
  try {
    const scheduler = Scheduler.createScheduler({ rng: () => 0 });
    const crowd = Crowd.createCrowd({ rng: seeded(8), waves: false, scheduler });
    for (const x of [-0.8, -0.6, -0.4, -0.2]) Crowd.spawn(crowd, { x, state: Crowd.STATES.IDLE });
    const starts = [];
    for (let i = 0; i < Math.round(EARLY_SEC / STEP); i++) {
      const dances = crowd.stats.activities.dance || 0;
      Crowd.update(crowd, STEP, 0, []);
      if ((crowd.stats.activities.dance || 0) > dances) starts.push(scheduler.time);
    }
    assert.ok(starts.length >= 1 && starts.length <= 2, starts.join());
    for (const gap of gaps(starts)) {
      assert.ok(gap >= TUNE.ANIMATION_COOLDOWN_SEC - 1e-6, starts.join());
    }
  } finally {
    Config.CROWD.ROUTINE_WEIGHTS = ROUTINE_WEIGHTS;
  }
});
