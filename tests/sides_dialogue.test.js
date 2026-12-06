'use strict';

// Run from the project folder:  node tests/sides_dialogue.test.js
// No dependencies. The game stays classic-script; the files are evaluated in a vm context.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadGame() {
  const context = vm.createContext({});
  for (const file of ['js/config.js', 'js/data.js', 'js/physics.js', 'js/crowd.js']) {
    const filename = path.join(ROOT, file);
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  }
  return context.Mediocrity;
}

const { Config, Data, Crowd } = loadGame();
const { IDLE, STANDING, LEAVING } = Crowd.STATES;
const { WORK, FUN } = Config.SIDES;
const CENTRE = Config.CROWD.CENTRE_LINE_X;

// The dialogue timings are private to js/crowd.js; these mirror them
const RANGE = 0.45;
const LINE_SEC = 3.5;
const PAUSE_SEC = 0.6;
const COOLDOWN_SEC = 10;
const STEP = 0.125; // Exact in binary, so the crowd's clock does not drift

const LINES = fs.readFileSync(path.join(ROOT, 'notes/stick_dialogue.md'), 'utf8')
  .split(/\r?\n/)
  .filter((row) => row.includes('|'))
  .map((row) => row.split('|')[1].trim());

function loadMiniOpeningLines(file) {
  const opening = [];
  let inConv = false;
  let taken = 0;
  for (const raw of fs.readFileSync(path.join(ROOT, file), 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('## ')) {
      inConv = true;
      taken = 0;
      continue;
    }
    if (inConv && taken < 2) {
      opening.push(line.replace(/^[AB]:\s+/, '').replace(/[\u2018\u2019]/g, "'"));
      taken++;
    }
  }
  return opening;
}

const ALL_LINES = [
  ...LINES,
  ...loadMiniOpeningLines('notes/mini_conversations_mundane.md'),
  ...loadMiniOpeningLines('notes/mini_conversations_whimsical.md')
];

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

function quietCrowd() {
  return Crowd.createCrowd({ rng: () => 0.5, waves: false });
}

// Standing figures stay put and take up no routine, so only speech changes
function stand(crowd, x, options) {
  return Crowd.spawn(crowd, { x, direction: 1, state: STANDING, ...options });
}

// Steps the crowd until its speech clock reads `time`
function advanceTo(crowd, time) {
  while (crowd.speechTime < time) {
    Crowd.update(crowd, STEP, 0);
  }
  assert.equal(crowd.speechTime, time, 'time must be a multiple of STEP');
}

// The first line starts on the first update; its reply and its end follow
const START = STEP;
const REPLY_AT = START + LINE_SEC;
const END_AT = REPLY_AT + LINE_SEC;

// First step at or after `time`
function stepAt(time) {
  return Math.ceil(time / STEP) * STEP;
}

function assertSpeech(crowd, speaker, listener, text) {
  assert.ok(crowd.speech, 'expected a speech bubble');
  assert.equal(crowd.speech.speaker, speaker);
  assert.equal(crowd.speech.listener, listener);
  assert.equal(crowd.speech.text, text);
}

// ---------------------------------------------------------------------------
// pickActivity(side)
// ---------------------------------------------------------------------------

for (const [side, list, other] of [[WORK, Data.WORK, Data.FUN], [FUN, Data.FUN, Data.WORK]]) {
  test(`pickActivity('${side}') returns each ${side} activity and nothing else`, () => {
    assert.ok(list.length > 0);
    const picked = list.map((_, i) => Data.pickActivity(side, () => (i + 0.5) / list.length));
    picked.forEach((activity, i) => assert.equal(activity, list[i]));
    assert.equal(Data.pickActivity(side, () => 0), list[0]);
    assert.equal(Data.pickActivity(side, () => 1 - 1e-12), list[list.length - 1]);
    for (const activity of list) {
      assert.equal(activity.side, side);
      assert.ok(!other.some((o) => o.name === activity.name), activity.name + ' is on both sides');
    }
  });

  test(`pickActivity('${side}') stays on its side with the default random source`, () => {
    for (let i = 0; i < 500; i++) {
      assert.ok(list.includes(Data.pickActivity(side)));
    }
  });
}

test('pickActivity returns null for anything but a crowd side', () => {
  for (const side of [undefined, null, '', 'plank', 'left', 'right', 'WORK']) {
    assert.equal(Data.pickActivity(side, () => 0), null);
  }
});

// ---------------------------------------------------------------------------
// The side split in crowd spawning
// ---------------------------------------------------------------------------

function assertOnSide(figure, side) {
  assert.equal(figure.crowdSide, side);
  assert.ok((side === WORK ? Data.WORK : Data.FUN).includes(figure.activity),
    'activity does not belong to ' + side);
}

test('figures spawned left of the centre line are fun, right of it work, whatever way they face', () => {
  const crowd = quietCrowd();
  for (const x of [-0.9, -0.4, -0.001, 0.001, 0.4, 0.9]) {
    for (const direction of [-1, 1]) {
      assertOnSide(stand(crowd, CENTRE + x, { direction }), x < 0 ? FUN : WORK);
    }
  }
});

test('a figure spawned on the centre line takes the side it faces', () => {
  const crowd = quietCrowd();
  assertOnSide(stand(crowd, CENTRE, { direction: -1 }), FUN);
  assertOnSide(stand(crowd, CENTRE, { direction: 1 }), WORK);
});

test('the starting residents split evenly between the two sides', () => {
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(3), waves: false }));
  for (const side of [FUN, WORK]) {
    const members = crowd.figures.filter((f) => f.crowdSide === side);
    assert.equal(members.length, Config.CROWD.SIZE_PER_SIDE);
    for (const f of members) {
      assertOnSide(f, side);
      assert.ok(side === FUN ? f.x < CENTRE : f.x > CENTRE);
    }
  }
});

test('commuters join the side they head for, and their activity always matches their crowd side', () => {
  const crowd = Crowd.createCrowd({ rng: seeded(11) });
  const joined = new Map();
  const seen = new Set();
  for (let i = 0; i < Math.round(300 / Config.LOOP.FIXED_DT); i++) {
    Crowd.update(crowd, Config.LOOP.FIXED_DT, 0);
    for (const f of crowd.figures) {
      const first = joined.get(f.id);
      if (first) {
        assertOnSide(f, f.crowdSide);
        continue;
      }
      // Newcomers are still at the centre, with their destination set
      assert.ok(Number.isFinite(f.targetX), 'a newcomer should be heading somewhere');
      const offset = f.targetX - CENTRE;
      const side = Math.abs(offset) > 1e-9
        ? (offset < 0 ? FUN : WORK)
        : (f.direction < 0 ? FUN : WORK);
      assertOnSide(f, side);
      joined.set(f.id, { side });
      seen.add(side);
    }
  }
  assert.equal(seen.size, 2, 'commuters should have joined both sides');
});

// ---------------------------------------------------------------------------
// Dialogue and its cooldowns
// ---------------------------------------------------------------------------

test('two figures within range exchange a line and a reply, across sides or on one', () => {
  for (const xs of [[-0.1, 0.1], [0.3, 0.5], [-0.5, -0.3]]) {
    const crowd = quietCrowd();
    const [a, b] = xs.map((x) => stand(crowd, x));
    advanceTo(crowd, START);
    assertSpeech(crowd, a, b, LINES[0]);
    advanceTo(crowd, stepAt(REPLY_AT) - STEP);
    assertSpeech(crowd, a, b, LINES[0]); // Held, not flickering
    advanceTo(crowd, stepAt(REPLY_AT));
    assertSpeech(crowd, b, a, LINES[1]);
    advanceTo(crowd, stepAt(END_AT) - STEP);
    assertSpeech(crowd, b, a, LINES[1]);
    advanceTo(crowd, stepAt(END_AT));
    assert.equal(crowd.speech, null);
  }
});

test('speech reaches as far as the range and no further', () => {
  const inRange = quietCrowd();
  stand(inRange, 0);
  stand(inRange, RANGE);
  advanceTo(inRange, START);
  assert.ok(inRange.speech);

  const outOfRange = quietCrowd();
  stand(outOfRange, 0);
  stand(outOfRange, RANGE + 0.001);
  advanceTo(outOfRange, 20);
  assert.equal(outOfRange.speech, null);
});

test('faded-out and leaving figures do not talk', () => {
  for (const options of [{ alpha: 0.49 }, { state: LEAVING, speed: 0 }]) {
    const crowd = quietCrowd();
    stand(crowd, 0.2);
    const other = stand(crowd, 0.3, options);
    Crowd.update(crowd, 1e-6, 0); // Too short a step to fade in or walk away
    assert.equal(crowd.speech, null, JSON.stringify(options));
    assert.ok(crowd.figures.includes(other));
  }
});

test('a pair that has talked waits out its cooldown before talking again', () => {
  const crowd = quietCrowd();
  const a = stand(crowd, 0.2);
  const b = stand(crowd, 0.3);
  const end = stepAt(END_AT);
  advanceTo(crowd, end);
  assert.equal(crowd.speech, null);
  assert.equal(a.nextSpeechAt, end + COOLDOWN_SEC);
  assert.equal(b.nextSpeechAt, end + COOLDOWN_SEC);
  const again = stepAt(end + COOLDOWN_SEC);
  while (crowd.speechTime < again - STEP) {
    Crowd.update(crowd, STEP, 0);
    assert.equal(crowd.speech, null, 'spoke during the cooldown at ' + crowd.speechTime);
  }
  advanceTo(crowd, again);
  assertSpeech(crowd, a, b, LINES[2]);
});

test('one bubble at a time; another pair may start after a short pause', () => {
  const crowd = quietCrowd();
  const a = stand(crowd, -0.6);
  const b = stand(crowd, -0.55); // Closest pair goes first
  const c = stand(crowd, 0.5);
  const d = stand(crowd, 0.6);
  advanceTo(crowd, START);
  assertSpeech(crowd, a, b, LINES[0]);
  assert.equal(c.nextSpeechAt, 0);
  const end = stepAt(END_AT);
  advanceTo(crowd, end);
  assert.equal(crowd.speech, null);
  const next = stepAt(end + PAUSE_SEC);
  advanceTo(crowd, next - STEP);
  assert.equal(crowd.speech, null);
  advanceTo(crowd, next);
  assertSpeech(crowd, c, d, LINES[2]);
});

test('a figure on cooldown is passed over, even by a fresh neighbour', () => {
  const crowd = quietCrowd();
  stand(crowd, 0.2);
  stand(crowd, 0.3);
  const end = stepAt(END_AT);
  advanceTo(crowd, end);
  const fresh = stand(crowd, 0.25);
  advanceTo(crowd, end + 5);
  assert.equal(crowd.speech, null);
  assert.equal(fresh.nextSpeechAt, 0);
});

test('with no reply possible, the talk ends and both cool down', () => {
  const cases = {
    'drifted apart': (crowd, b) => { b.x = 0.2 + RANGE + 0.01; },
    'listener gone': (crowd, b) => { crowd.figures.splice(crowd.figures.indexOf(b), 1); },
    'listener leaving': (crowd, b) => { b.state = LEAVING; b.speed = 0; }
  };
  for (const [name, interrupt] of Object.entries(cases)) {
    const crowd = quietCrowd();
    const a = stand(crowd, 0.2);
    const b = stand(crowd, 0.3);
    advanceTo(crowd, START);
    interrupt(crowd, b);
    // Out of range is only noticed when the line is over; the others at once
    const end = name === 'drifted apart' ? stepAt(REPLY_AT) : START + STEP;
    advanceTo(crowd, end);
    assert.equal(crowd.speech, null, name);
    assert.equal(a.nextSpeechAt, end + COOLDOWN_SEC, name);
    assert.equal(b.nextSpeechAt, end + COOLDOWN_SEC, name);
    assert.equal(crowd.nextSpeechAt, end + PAUSE_SEC, name);
  }
});

test('exchanges work through the full dialogue pool in pairs, then wrap', () => {
  assert.ok(ALL_LINES.length >= 140, 'expected a varied script, got ' + ALL_LINES.length + ' lines');
  assert.equal(ALL_LINES.length % 2, 0, 'every line needs a reply');
  const crowd = quietCrowd();
  stand(crowd, 0.2);
  stand(crowd, 0.3);
  const heard = [];
  let last = null;
  // One pair takes two lines plus the cooldown
  const limit = (ALL_LINES.length / 2 + 2) * (2 * LINE_SEC + COOLDOWN_SEC + 1);
  while (heard.length < ALL_LINES.length + 2 && crowd.speechTime < limit) {
    Crowd.update(crowd, STEP, 0);
    if (crowd.speech && crowd.speech !== last) {
      heard.push(crowd.speech.text);
    }
    last = crowd.speech;
  }
  assert.deepEqual(heard, [...ALL_LINES, ALL_LINES[0], ALL_LINES[1]]);
});

test('idle residents can talk too', () => {
  const crowd = quietCrowd();
  const a = Crowd.spawn(crowd, { x: 0.2, state: IDLE });
  const b = Crowd.spawn(crowd, { x: 0.3, state: IDLE });
  Crowd.update(crowd, STEP, 0);
  assertSpeech(crowd, a, b, LINES[0]);
});
