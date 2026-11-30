'use strict';

// Run from the project folder:  node tests/sound_mapping.test.js
// Item-to-material mapping and sound parameters are checked as plain data: no
// AudioContext exists. Only the playback tests (unknown materials, mute) add a
// fake one, because silence cannot be told apart from "no audio" without it.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

// Every droppable item and the material it should sound like
const EXPECTED_ITEMS = {
  light: { itemName: 'Paperclip & Sticky Note', material: 'metal' },
  medium: { itemName: 'Ceramic Coffee Mug', material: 'ceramic' },
  heavy: { itemName: 'Thick Hardcover Manual', material: 'paper' }
};

// First tone of each voice must sit in the band of the pitch named in the notes (Hz)
const PITCH_BANDS = { low: [20, 300], mid: [300, 1000], high: [1000, 8000] };

const NOTES = read('notes/impact_sounds.md').trim().split(/\r?\n/).map((line) => {
  const fields = line.split('|').map((field) => field.trim());
  return {
    name: line.split(/[ :]/)[0],
    pitch: fields[1],
    decayMs: parseInt(fields[2], 10)
  };
});

// Records what sound.js asks of WebAudio
function createFakeAudio() {
  const log = { sources: 0, gains: [] };
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {}
  });
  const node = () => ({ connect() {}, start() {}, stop() {}, gain: param(), frequency: param() });
  const source = () => { log.sources += 1; return node(); };

  function FakeAudioContext() {
    return {
      state: 'running',
      currentTime: 0,
      sampleRate: 100,
      destination: {},
      createGain: () => { const gain = node(); log.gains.push(gain); return gain; },
      createOscillator: source,
      createBufferSource: source,
      createBiquadFilter: node,
      createBuffer: () => ({ getChannelData: () => new Float32Array(100) })
    };
  }

  return { log, FakeAudioContext };
}

// Loads the data and sound scripts. Without { audio: true } there is no AudioContext.
// { muted } overrides the config flag before sound.js reads it.
function load({ audio = false, muted } = {}) {
  const fake = createFakeAudio();
  const listeners = {};
  const context = vm.createContext({
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); }
  });
  if (audio) {
    context.AudioContext = fake.FakeAudioContext;
  }

  for (const file of ['js/config.js', 'js/data.js', 'js/physics.js']) {
    vm.runInContext(read(file), context, { filename: file });
  }
  if (muted !== undefined) {
    context.Mediocrity.Config.AUDIO.MUTED = muted;
  }
  vm.runInContext(read('js/sound.js'), context, { filename: 'js/sound.js' });

  return {
    game: context.Mediocrity,
    log: fake.log,
    // log.gains[0] is the master gain, created by the first gesture
    gesture: () => listeners.pointerdown.forEach((fn) => fn())
  };
}

// ---------------------------------------------------------------------------
// Item-to-material mapping
// ---------------------------------------------------------------------------
test('the expected items are exactly the droppable items', () => {
  const { game } = load();
  const expected = Object.keys(EXPECTED_ITEMS).sort();

  assert.deepEqual(Object.keys(game.Data.tiers).sort(), expected);
  assert.deepEqual(Object.keys(game.Config.WEIGHT_TIERS).sort(), expected);
  assert.deepEqual(Array.from(game.Config.WEIGHT_TIER_ORDER).sort(), expected);
});

for (const [tier, expected] of Object.entries(EXPECTED_ITEMS)) {
  test(`${expected.itemName} (${tier}) sounds like ${expected.material}`, () => {
    const { game } = load();
    const item = game.Data.tiers[tier];

    assert.equal(item.itemName, expected.itemName);
    assert.equal(game.Config.WEIGHT_TIERS[tier].itemName, expected.itemName);
    assert.equal(item.material, expected.material);
    assert.ok(Object.hasOwn(game.Audio.MATERIALS, item.material));
  });
}

// ---------------------------------------------------------------------------
// Per-material sound parameters
// ---------------------------------------------------------------------------
test('the parameter table holds exactly the materials in the notes', () => {
  const { game } = load();
  assert.deepEqual(
    Object.keys(game.Audio.MATERIALS).sort(),
    NOTES.map((note) => note.name).sort()
  );
});

for (const note of NOTES) {
  test(`${note.name} parameters are playable and follow the notes`, () => {
    const { game } = load();
    const spec = game.Audio.MATERIALS[note.name];
    assert.ok(spec, 'no parameters');

    assert.equal(spec.decay, note.decayMs / 1000);

    assert.ok(spec.tones.length > 0, 'no tones');
    for (const [freq, level] of spec.tones) {
      assert.ok(freq >= 20 && freq <= 20000, `tone frequency ${freq}`);
      assert.ok(level > 0 && level <= 1, `tone level ${level}`);
    }

    const [min, max] = PITCH_BANDS[note.pitch];
    const pitch = spec.tones[0][0];
    assert.ok(pitch >= min && pitch < max, `${pitch} Hz is not ${note.pitch}`);

    const noise = spec.noise;
    assert.ok(['lowpass', 'bandpass', 'highpass'].includes(noise.filter), noise.filter);
    assert.ok(noise.freq >= 20 && noise.freq <= 20000, `noise frequency ${noise.freq}`);
    assert.ok(noise.level > 0 && noise.level <= 1, `noise level ${noise.level}`);
    assert.ok(noise.time > 0, 'noise time');
    if (noise.attack !== undefined) {
      assert.ok(noise.attack > 0 && noise.attack < noise.time, 'noise attack');
    }
    // An exponential ramp needs a positive target pitch
    if (spec.bend !== undefined) {
      assert.ok(spec.bend > 0, 'bend');
    }
  });
}

// ---------------------------------------------------------------------------
// Unknown items. There is no default material: the fallback is silence.
// ---------------------------------------------------------------------------
test('an unknown material has no parameters and plays nothing', () => {
  const { game, log, gesture } = load({ audio: true });
  gesture();

  for (const unknown of ['granite', 'Metal', '', undefined, null]) {
    assert.equal(game.Audio.MATERIALS[unknown], undefined, String(unknown));
    assert.equal(game.Audio.playImpact(unknown), false, String(unknown));
  }
  assert.equal(log.sources, 0);

  // Control: the same context does play a known material afterwards
  assert.equal(game.Audio.playImpact('wood'), true);
  assert.ok(log.sources > 0);
});

test('an unknown item cannot be dropped, so it never lands', () => {
  const { game } = load();
  const world = game.Physics.createWorld(game.Config);

  assert.equal(game.Data.tiers.anvil, undefined);
  assert.equal(game.Physics.dropObject(world, 'anvil', 0), null);
  assert.equal(world.objects.length, 0);
});

// ---------------------------------------------------------------------------
// Mute flag
// ---------------------------------------------------------------------------
test('the mute flag is off by default', () => {
  const { game } = load();
  assert.equal(game.Config.AUDIO.MUTED, false);
});

test('starting muted keeps every item silent until unmuted', () => {
  const { game, log, gesture } = load({ audio: true, muted: true });
  gesture();
  assert.equal(log.gains[0].gain.value, 0);

  for (const { material } of Object.values(EXPECTED_ITEMS)) {
    assert.equal(game.Audio.playImpact(material), false, material);
  }
  assert.equal(log.sources, 0);

  game.Audio.setMuted(false);
  assert.ok(log.gains[0].gain.value > 0);
  assert.equal(game.Audio.playImpact('metal'), true);
});

test('muting zeroes the master gain and unmuting restores it', () => {
  const { game, log, gesture } = load({ audio: true });
  gesture();
  const level = log.gains[0].gain.value;
  assert.ok(level > 0);
  assert.equal(game.Audio.playImpact('glass'), true);
  const played = log.sources;

  game.Audio.setMuted(true);
  assert.equal(log.gains[0].gain.value, 0); // cuts sounds still ringing
  assert.equal(game.Audio.playImpact('glass'), false);
  assert.equal(log.sources, played);

  game.Audio.setMuted(false);
  assert.equal(log.gains[0].gain.value, level);
  assert.equal(game.Audio.playImpact('glass'), true);
});

test('muting before the first gesture still applies', () => {
  const { game, log, gesture } = load({ audio: true });
  game.Audio.setMuted(true);
  gesture();

  assert.equal(log.gains[0].gain.value, 0);
  assert.equal(game.Audio.playImpact('wood'), false);
  assert.equal(log.sources, 0);
});
