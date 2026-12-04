'use strict';

// Run from the project folder:  node tests/scheduler.test.js
// Timing of animations and conversations: js/scheduler.js, alone and in the crowd.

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
const STEP = Config.LOOP.FIXED_DT;
const ANIMATION = Scheduler.CHANNELS.ANIMATION;
const CONVERSATION = Scheduler.CHANNELS.CONVERSATION;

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

const names = (list) => Array.from(list, (a) => a.name);

test('the tuning is within the intended ranges', () => {
  assert.ok(TUNE.ANIMATION.MIN_GAP_SEC >= 20 && TUNE.ANIMATION.MIN_GAP_SEC <= 30);
  assert.ok(TUNE.ANIMATION.AVG_GAP_SEC >= 45 && TUNE.ANIMATION.AVG_GAP_SEC <= 90);
  assert.ok(TUNE.CONVERSATION.MIN_GAP_SEC < TUNE.ANIMATION.MIN_GAP_SEC);
  assert.ok(TUNE.CONVERSATION.AVG_GAP_SEC < TUNE.ANIMATION.AVG_GAP_SEC);
  assert.ok(TUNE.ANIMATION_COOLDOWN_SEC >= 180);
});

for (const [roll, gap] of [
  [0, TUNE.ANIMATION.MIN_GAP_SEC],
  [0.5, TUNE.ANIMATION.AVG_GAP_SEC]
]) {
  test('after an animation the next is due ' + gap + ' s later (roll ' + roll + ')', () => {
    const s = Scheduler.createScheduler({ rng: () => roll });
    Scheduler.update(s, 100);
    Scheduler.recordAnimation(s, 'typing', WORK);
    Scheduler.update(s, gap - 0.01);
    assert.equal(Scheduler.isDue(s, ANIMATION), false);
    Scheduler.update(s, 0.02);
    assert.equal(Scheduler.isDue(s, ANIMATION), true);
  });
}

test('conversations are timed apart from animations', () => {
  const s = Scheduler.createScheduler({ rng: () => 0 });
  Scheduler.update(s, 100);
  Scheduler.recordConversation(s);
  assert.equal(Scheduler.isDue(s, ANIMATION), true);
  assert.equal(Scheduler.isDue(s, CONVERSATION), false);
  Scheduler.update(s, TUNE.CONVERSATION.MIN_GAP_SEC);
  assert.equal(Scheduler.isDue(s, CONVERSATION), true);
});

test('an animation cools down, under either of its names', () => {
  const s = Scheduler.createScheduler();
  Scheduler.recordAnimation(s, 'spar', FUN);
  assert.equal(Scheduler.isCooledDown(s, 'sword fighting'), false);
  Scheduler.update(s, TUNE.ANIMATION_COOLDOWN_SEC - 0.01);
  assert.equal(Scheduler.isCooledDown(s, 'spar'), false);
  Scheduler.update(s, 0.02);
  assert.equal(Scheduler.isCooledDown(s, 'spar'), true);
});

test('play and work take turns, unless the side due cannot start for a while', () => {
  const s = Scheduler.createScheduler({ rng: () => 0 });
  Scheduler.update(s, 100);
  Scheduler.recordAnimation(s, 'juggling', FUN);
  Scheduler.update(s, TUNE.ANIMATION.MIN_GAP_SEC);
  assert.equal(Scheduler.canAnimate(s, WORK), true);
  assert.equal(Scheduler.canAnimate(s, FUN), false);
  Scheduler.update(s, TUNE.SIDE_WAIT_SEC);
  assert.equal(Scheduler.canAnimate(s, FUN), true);
});

test('unseen animations are preferred only a long enough gap after the last new one', () => {
  const s = Scheduler.createScheduler();
  const list = [{ name: 'typing' }, { name: 'raking' }];
  Scheduler.recordAnimation(s, 'typing', WORK);
  // Still cooling down: only the unseen one is on offer
  assert.deepEqual(names(Scheduler.rankActivities(s, list)[0]), ['raking']);
  Scheduler.update(s, TUNE.ANIMATION_COOLDOWN_SEC);
  assert.deepEqual(names(Scheduler.rankActivities(s, list)[0]), ['raking']);
  // A new one has just been shown: the seen one goes first
  Scheduler.recordAnimation(s, 'mopping', WORK);
  assert.deepEqual(names(Scheduler.rankActivities(s, list)[0]), ['typing']);
  Scheduler.update(s, TUNE.NEW_ANIMATION_GAP_SEC);
  assert.deepEqual(names(Scheduler.rankActivities(s, list)[0]), ['raking']);
});

// Twenty minutes of a crowd on one scheduler, noting every start
function run(seed) {
  const scheduler = Scheduler.createScheduler({ rng: seeded(seed + 100) });
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(seed), scheduler }));
  const animations = [];
  const conversations = [];
  const seen = { actions: {}, spars: 0 };
  const heard = new Set(); // Talk groups that have had their free first bubble
  for (let i = 1; i <= Math.round(1200 / STEP); i++) {
    const talks = scheduler.starts[CONVERSATION];
    const groupId = crowd.nextGroupId;
    const line = crowd.speechLine;
    Crowd.update(crowd, STEP, 0, []);
    // Every new talk group and speech exchange was scheduled, but for a
    // group's first bubble
    let free = 0;
    for (const g of crowd.groups) {
      if (g.heard && !heard.has(g.id)) {
        heard.add(g.id);
        free++;
      }
    }
    const begun = crowd.nextGroupId - groupId + (crowd.speechLine !== line ? 1 : 0);
    assert.equal(begun - free, scheduler.starts[CONVERSATION] - talks);
    const time = scheduler.time;
    for (const [name, n] of Object.entries(crowd.stats.actions)) {
      if (n > (seen.actions[name] || 0)) {
        const side = Data.WORK.some((a) => a.name === name) ? WORK : FUN;
        animations.push({ time, id: name, side });
        seen.actions[name] = n;
      }
    }
    if (crowd.stats.spars > seen.spars) {
      animations.push({ time, id: 'sword fighting', side: FUN });
      seen.spars = crowd.stats.spars;
    }
    if (scheduler.starts[CONVERSATION] > talks) conversations.push(time);
  }
  return { animations, conversations, scheduler };
}

const gaps = (times) => times.slice(1).map((t, i) => t - times[i]);
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

for (const seed of [1, 2, 3]) {
  test('twenty minutes of crowd keeps to the schedule (seed ' + seed + ')', () => {
    const { animations, conversations, scheduler } = run(seed);
    const summary = JSON.stringify(animations.map((a) => [Math.round(a.time), a.id]));
    assert.equal(animations.length, scheduler.starts[ANIMATION], summary);

    const between = gaps(animations.map((a) => a.time));
    assert.ok(Math.min(...between) >= TUNE.ANIMATION.MIN_GAP_SEC - 1e-6, summary);
    assert.ok(mean(between) >= 45 && mean(between) <= 90, mean(between) + ' ' + summary);

    const last = {};
    for (const a of animations) {
      if (a.id in last) assert.ok(a.time - last[a.id] >= TUNE.ANIMATION_COOLDOWN_SEC - 1e-6, summary);
      last[a.id] = a.time;
    }

    const early = new Set(animations.filter((a) => a.time <= 300).map((a) => a.id));
    assert.ok(early.size >= 2 && early.size <= 13, summary);

    const play = animations.filter((a) => a.side === FUN).length;
    assert.ok(Math.abs(play - (animations.length - play)) <= 3, summary);

    const talk = gaps(conversations);
    assert.ok(Math.min(...talk) >= TUNE.CONVERSATION.MIN_GAP_SEC - 1e-6);
    assert.ok(mean(talk) < mean(between) && conversations.length > animations.length);
  });
}
