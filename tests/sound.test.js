'use strict';

// Run from the project folder:  node tests/sound.test.js
// Boots the sound wiring in a vm context with a stub DOM and a stub AudioContext.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

function bootGame() {
  // Accepts any canvas or audio call; every method returns the same stub
  const stub = new Proxy(function () {}, {
    get: (target, key) => (key === Symbol.toPrimitive ? () => 0 : stub),
    set: () => true,
    apply: () => stub
  });
  const canvas = () => ({ width: 0, height: 0, getContext: () => stub });
  const gameCanvas = canvas();
  const listeners = {};
  const audio = { contexts: 0, started: 0 };

  function FakeAudioContext() {
    audio.contexts += 1;
    const node = () => ({
      connect() {},
      start: () => { audio.started += 1; },
      stop() {},
      gain: stub,
      frequency: stub
    });
    return {
      state: 'running',
      currentTime: 0,
      sampleRate: 100,
      destination: {},
      createGain: node,
      createOscillator: node,
      createBufferSource: node,
      createBiquadFilter: node,
      createBuffer: () => ({ getChannelData: () => new Float32Array(100) })
    };
  }

  const context = vm.createContext({
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    AudioContext: FakeAudioContext,
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    requestAnimationFrame() {},
    cancelAnimationFrame() {},
    document: {
      readyState: 'complete',
      addEventListener() {},
      getElementById: (id) => (id === 'game-canvas' ? gameCanvas : null),
      createElement: canvas
    }
  });
  context.window = context;

  for (const file of ['js/config.js', 'js/data.js', 'js/physics.js', 'js/sound.js', 'js/main.js']) {
    vm.runInContext(read(file), context, { filename: file });
  }

  return {
    game: context.Mediocrity,
    audio,
    gesture: () => listeners.pointerdown.forEach((fn) => fn())
  };
}

test('every material in the notes has a synth voice with the noted decay', () => {
  const { game } = bootGame();
  const lines = read('notes/impact_sounds.md').trim().split(/\r?\n/);
  assert.equal(lines.length, Object.keys(game.Audio.MATERIALS).length);

  for (const line of lines) {
    const name = line.split(/[ :]/)[0];
    const decayMs = Number(/(\d+)ms/.exec(line)[1]);
    assert.equal(game.Audio.MATERIALS[name].decay, decayMs / 1000, name);
  }
});

test('every droppable item maps to a known material', () => {
  const { game } = bootGame();
  for (const tier of game.Config.WEIGHT_TIER_ORDER) {
    assert.ok(game.Audio.MATERIALS[game.Data.tiers[tier].material], tier);
  }
});

test('no AudioContext and no sound before a user gesture', () => {
  const { game, audio, gesture } = bootGame();
  assert.equal(game.Audio.playImpact('wood'), false);
  assert.equal(audio.contexts, 0);

  gesture();
  gesture();
  assert.equal(audio.contexts, 1);
  assert.equal(game.Audio.playImpact('wood'), true);
});

test('the mute flag silences impacts', () => {
  const { game, audio, gesture } = bootGame();
  gesture();
  game.Audio.setMuted(true);
  assert.equal(game.Audio.playImpact('glass'), false);
  assert.equal(audio.started, 0);
});

test('a landing plays one impact for the item material', () => {
  const { game } = bootGame();
  const played = [];
  game.Audio.playImpact = (material) => played.push(material);

  game.Physics.dropObject(game.app.state.physics, 'medium', 0);
  for (let i = 0; i < 180; i++) {
    game.app.stepOnce();
  }

  assert.deepEqual(played, ['ceramic']);
});

test('landing each droppable item plays its mapped material', () => {
  const { game } = bootGame();
  const played = [];
  game.Audio.playImpact = (material) => played.push(material);

  for (const tier of game.Config.WEIGHT_TIER_ORDER) {
    game.app.restart();
    played.length = 0;
    assert.ok(game.Physics.dropObject(game.app.state.physics, tier, 0), tier);
    for (let i = 0; i < 180; i++) {
      game.app.stepOnce();
    }
    assert.deepEqual(played, [game.Data.tiers[tier].material], tier);
  }
});
