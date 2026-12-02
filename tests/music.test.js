'use strict';

// Run from the project folder:  node tests/music.test.js
// Boots songs.js + music.js in a vm context with a fake <audio> element.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const DEG = Math.PI / 180;

function boot(configOverrides) {
  const listeners = {};
  const elements = [];

  function FakeAudio() {
    const el = {
      paused: true,
      plays: 0,
      currentTime: 0,
      duration: 100,
      volume: 1,
      play() { el.paused = false; el.plays += 1; return Promise.resolve(); },
      pause() { el.paused = true; },
      removeAttribute() {}
    };
    elements.push(el);
    return el;
  }

  const context = vm.createContext({
    Audio: FakeAudio,
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); }
  });
  context.window = context;

  vm.runInContext(read('js/config.js'), context, { filename: 'js/config.js' });
  Object.assign(context.Mediocrity.Config.AUDIO, configOverrides || {});
  for (const file of ['js/sound.js', 'js/songs.js', 'js/music.js']) {
    vm.runInContext(read(file), context, { filename: file });
  }

  return {
    game: context.Mediocrity,
    elements,
    gesture: () => listeners.pointerdown.forEach((fn) => fn())
  };
}

function settle(music, thetaRad, seconds) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    music.update(1 / 60, thetaRad);
  }
}

test('every song stem points at an existing audio file', () => {
  const { game } = boot();
  assert.ok(game.Songs.list.length >= 1);
  const ids = new Set();
  for (const song of game.Songs.list) {
    assert.ok(!ids.has(song.id), 'duplicate song id ' + song.id);
    ids.add(song.id);
    assert.ok(song.stems.length >= 1, song.id);
    for (const stem of song.stems) {
      assert.ok(fs.existsSync(path.join(ROOT, stem.src)), stem.src);
    }
  }
});

test('the configured song loads one element per stem', () => {
  const { game, elements } = boot();
  assert.equal(game.Music.currentSong(), 'porch-light-glow');
  assert.equal(elements.length, 3);
  assert.ok(elements.every((el) => el.loop === true));
  assert.ok(elements.every((el) => el.src.indexOf('%20') !== -1), 'spaces are URL-encoded');
});

test('curves interpolate linearly and clamp at both ends', () => {
  const { game } = boot();
  const curve = [[4, 1], [12, 0]];
  assert.equal(game.Music.curveGain(curve, 0), 1);
  assert.equal(game.Music.curveGain(curve, 8), 0.5);
  assert.equal(game.Music.curveGain(curve, 40), 0);
  assert.equal(game.Music.curveGain(undefined, 10), 1);
});

test('a step in a curve cuts the gain the moment its angle is passed', () => {
  const { game } = boot();
  const curve = [[2, 1], [4, 0.6], [4, 0]];
  assert.equal(game.Music.curveGain(curve, 3), 0.8);
  assert.equal(game.Music.curveGain(curve, 4), 0.6);
  assert.equal(game.Music.curveGain(curve, 4.0001), 0);
});

test('every stem of every song is at full gain at level', () => {
  const { game } = boot();
  for (const song of game.Songs.list) {
    for (const stem of song.stems) {
      assert.equal(game.Music.stemGain(stem, 0), 1, song.id + '/' + stem.id);
    }
  }
});

test('Porch Light Glow: drums and bass thin then cut at the Golden Mean edge on both sides', () => {
  const { game } = boot();
  const edge = game.Config.PHYSICS.GOLDEN_MEAN_DEG;
  const [other, bass, drums] = ['other', 'bass', 'drums'].map((id) =>
    game.Songs.byId('porch-light-glow').stems.find((s) => s.id === id));
  const gain = (stem, deg) => game.Music.stemGain(stem, deg * DEG);

  for (const stem of [drums, bass]) {
    for (const sign of [-1, 1]) {
      // Slight fade inside the zone, nothing past the line
      const near = gain(stem, sign * (edge - 0.3));
      assert.ok(near < 0.8 && near > 0.5, stem.id + ' near edge: ' + near);
      assert.equal(gain(stem, sign * (edge + 0.1)), 0, stem.id + ' past edge');
      assert.equal(gain(stem, sign * 20), 0, stem.id + ' far out');
    }
  }
  // The melody stays everywhere
  assert.equal(gain(other, 20), 1);
  assert.equal(gain(other, -20), 1);
});

test('Porch Light Glow drops the drums and bass together on either side', () => {
  const { game, elements, gesture } = boot();
  gesture();
  const level = game.Config.AUDIO.MUSIC_LEVEL;

  // A drop-out is fast: a second past the line is silent
  settle(game.Music, -6 * DEG, 1);
  let mix = game.Music.getMix();
  assert.equal(mix.drums, 0, 'drums out left: ' + mix.drums);
  assert.equal(mix.bass, 0, 'bass out left: ' + mix.bass);
  assert.ok(mix.other > 0.98, 'melody stays: ' + mix.other);

  settle(game.Music, 0, 6);
  settle(game.Music, 6 * DEG, 1);
  mix = game.Music.getMix();
  assert.equal(mix.drums, 0, 'drums out right: ' + mix.drums);
  assert.equal(mix.bass, 0, 'bass out right: ' + mix.bass);
  assert.ok(mix.other > 0.98, 'melody stays: ' + mix.other);

  settle(game.Music, 0, 6);
  mix = game.Music.getMix();
  for (const id of Object.keys(mix)) {
    assert.ok(mix[id] > 0.98, id + ' back in: ' + mix[id]);
  }
  assert.ok(elements.every((el) => Math.abs(el.volume - level) < 0.01));
});

test('a stem coming back eases in instead of jumping', () => {
  const { game } = boot();
  settle(game.Music, -10 * DEG, 1);
  assert.equal(game.Music.getMix().drums, 0);
  game.Music.update(1 / 60, 0);
  const mix = game.Music.getMix();
  assert.ok(mix.drums > 0 && mix.drums < 0.1, 'one step barely brings the drums back: ' + mix.drums);
});

test('nothing plays before a user gesture; a gesture starts every stem', () => {
  const { elements, gesture } = boot();
  assert.ok(elements.every((el) => el.paused));
  gesture();
  gesture();
  assert.ok(elements.every((el) => !el.paused && el.plays === 1));
});

test('the mute button pauses and resumes the music', () => {
  const { game, elements, gesture } = boot();
  gesture();
  game.Audio.setMuted(true);
  assert.ok(elements.every((el) => el.paused));
  game.Music.update(1 / 60, 0);
  assert.ok(elements.every((el) => el.volume === 0));

  game.Audio.setMuted(false);
  assert.ok(elements.every((el) => !el.paused));
});

test('starting muted keeps the music silent after a gesture', () => {
  const { elements, gesture } = boot({ MUTED: true });
  gesture();
  assert.ok(elements.every((el) => el.paused));
});

test('drifting stems snap back to the first stem, across the loop seam', () => {
  const { game, elements, gesture } = boot();
  gesture();
  const [leader, near, far, ] = elements;
  leader.currentTime = 99.98; // about to loop
  near.currentTime = 0.01; // already looped: only 0.03 s apart
  far.currentTime = 50;

  settle(game.Music, 0, 1.05);
  assert.equal(near.currentTime, 0.01);
  assert.equal(far.currentTime, 99.98);
});

test('loading an unknown song keeps the current one', () => {
  const { game } = boot();
  assert.equal(game.Music.load('no-such-song'), false);
  assert.equal(game.Music.currentSong(), 'porch-light-glow');
});
