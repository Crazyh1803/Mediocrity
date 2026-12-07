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
const plain = (value) => JSON.parse(JSON.stringify(value));

function createMemoryStorage(initial) {
  const store = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, val) { store.set(key, String(val)); },
    removeItem(key) { store.delete(key); },
    clear() { store.clear(); },
    dump() { return Object.fromEntries(store.entries()); }
  };
}

function boot(configOverrides, options) {
  const opts = options || {};
  const listeners = {};
  const elements = [];
  const gains = [];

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

  function FakeAudioContext() {
    const param = () => ({
      value: 0,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {}
    });
    const node = () => ({ connect() {}, start() {}, stop() {}, gain: param(), frequency: param() });
    return {
      state: 'running',
      currentTime: 0,
      sampleRate: 100,
      destination: {},
      createGain() {
        const g = node();
        gains.push(g);
        return g;
      },
      createOscillator: node,
      createBufferSource: node,
      createBiquadFilter: node,
      createBuffer: () => ({ getChannelData: () => new Float32Array(100) })
    };
  }

  const globals = {
    Audio: FakeAudio,
    AudioContext: FakeAudioContext,
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); }
  };
  if (opts.storage) {
    globals.localStorage = opts.storage;
  }
  const context = vm.createContext(globals);
  context.window = context;

  vm.runInContext(read('js/config.js'), context, { filename: 'js/config.js' });
  Object.assign(context.Mediocrity.Config.AUDIO, configOverrides || {});
  for (const file of ['js/sound.js', 'js/songs.js', 'js/music.js']) {
    vm.runInContext(read(file), context, { filename: file });
  }

  return {
    game: context.Mediocrity,
    elements,
    gains,
    gesture: () => (listeners.pointerdown || []).forEach((fn) => fn())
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

test('resync ignores drift within 0.15s and skips buffering or seeking stems', () => {
  const { game, elements, gesture } = boot();
  gesture();
  const [leader, slight, buffered] = elements;
  leader.currentTime = 10.0;
  slight.currentTime = 10.1; // within 0.15s tolerance
  slight.readyState = 4;
  buffered.currentTime = 12.0; // drifted, but still buffering
  buffered.readyState = 2;

  settle(game.Music, 0, 1.05);
  assert.equal(slight.currentTime, 10.1);
  assert.equal(buffered.currentTime, 12.0);

  // Still skipped while actively seeking
  buffered.readyState = 4;
  buffered.seeking = true;
  settle(game.Music, 0, 1.05);
  assert.equal(buffered.currentTime, 12.0);

  // Once ready and not seeking, large drift resyncs to leader
  buffered.seeking = false;
  settle(game.Music, 0, 1.05);
  assert.equal(buffered.currentTime, 10.0);
});

test('playAll avoids seeking followers already within 0.15s of the leader', () => {
  const { game, elements, gesture } = boot();
  gesture();
  const [leader, close, drifted] = elements;
  leader.currentTime = 20.0;
  close.currentTime = 20.08;
  drifted.currentTime = 21.5;

  game.Music.setPaused(true);
  game.Music.setPaused(false);
  assert.equal(close.currentTime, 20.08);
  assert.equal(drifted.currentTime, 20.0);
});

test('loading an unknown song keeps the current one', () => {
  const { game } = boot();
  assert.equal(game.Music.load('no-such-song'), false);
  assert.equal(game.Music.currentSong(), 'porch-light-glow');
});

test('every audio file in assets/audio/ is registered and Dusty Crate Loop loads with matching stem curves', () => {
  const { game, elements } = boot();
  const audioDir = path.join(ROOT, 'assets', 'audio');
  const audioFiles = fs.readdirSync(audioDir)
    .filter((name) => name.endsWith('.m4a'))
    .map((name) => 'assets/audio/' + name)
    .sort();
  const registeredSrcs = plain(game.Songs.list)
    .flatMap((song) => song.stems.map((stem) => stem.src))
    .sort();
  assert.deepEqual(registeredSrcs, audioFiles, 'every .m4a file in assets/audio/ must be registered in js/songs.js');

  const added = game.Songs.byId('dusty-crate-loop');
  assert.ok(added, 'dusty-crate-loop is registered');
  assert.equal(added.title, 'Dusty Crate Loop');
  assert.deepEqual(plain(added.stems).map((s) => s.id), ['other', 'bass', 'drums']);

  const edge = game.Config.PHYSICS.GOLDEN_MEAN_DEG;
  const [other, bass, drums] = added.stems;
  assert.equal(game.Music.stemGain(other, 20 * DEG), 1);
  assert.equal(game.Music.stemGain(other, -20 * DEG), 1);
  for (const stem of [bass, drums]) {
    assert.equal(game.Music.stemGain(stem, 0), 1);
    assert.equal(game.Music.stemGain(stem, (edge + 0.1) * DEG), 0);
    assert.equal(game.Music.stemGain(stem, -(edge + 0.1) * DEG), 0);
  }

  const beforeCount = elements.length;
  assert.equal(game.Music.load('dusty-crate-loop'), true);
  assert.equal(game.Music.currentSong(), 'dusty-crate-loop');
  assert.equal(elements.length - beforeCount, 3);
});

test('Midnight Hangang and Seoul Loop are registered; every track is by DJ Cipher D', () => {
  const { game } = boot();
  assert.ok(game.Songs.list.every((song) => song.artist === 'DJ Cipher D'));

  const expected = {
    'midnight-hangang': ['other', 'bass', 'drums'],
    'seoul-loop': ['other', 'bass', 'drums']
  };
  const past = (game.Config.PHYSICS.GOLDEN_MEAN_DEG + 0.1) * DEG;
  for (const [id, stemIds] of Object.entries(expected)) {
    const song = game.Songs.byId(id);
    assert.ok(song, id + ' is registered');
    assert.deepEqual(plain(song.stems).map((s) => s.id), stemIds);
    for (const stem of song.stems) {
      const gain = stem.id === 'bass' || stem.id === 'drums' ? 0 : 1;
      assert.equal(game.Music.stemGain(stem, past), gain, id + '/' + stem.id);
      assert.equal(game.Music.stemGain(stem, -past), gain, id + '/' + stem.id);
    }
  }
});

test('settings persist through localStorage across reload and wire into music and SFX volumes', () => {
  const storage = createMemoryStorage();
  const first = boot(null, { storage });
  first.gesture();

  // Defaults when localStorage is empty
  assert.deepEqual(plain(first.game.Settings.get()), { musicVolume: 1, sfxVolume: 1, excluded: [] });

  first.game.Settings.setMusicVolume(0.4);
  first.game.Settings.setSfxVolume(0.5);
  first.game.Settings.setTrackEnabled('porch-light-glow', false);

  const saved = JSON.parse(storage.getItem('mediocrity.settings'));
  assert.deepEqual(saved, {
    musicVolume: 0.4,
    sfxVolume: 0.5,
    excluded: ['porch-light-glow']
  });

  // Live volume wiring on the first session
  first.game.Music.update(1 / 60, 0);
  const expectedMusicVol = first.game.Config.AUDIO.MUSIC_LEVEL * 0.4;
  assert.ok(first.elements.every((el) => Math.abs(el.volume - expectedMusicVol) < 0.01));
  assert.ok(Math.abs(first.gains[0].gain.value - 0.4 * 0.5) < 1e-9, 'SFX master gain scaled by sfxVolume');

  // Re-enabling removes the track from excluded; clamping bounds invalid volumes
  first.game.Settings.setMusicVolume(2.5);
  assert.equal(first.game.Settings.get().musicVolume, 1);
  first.game.Settings.setMusicVolume(-0.5);
  assert.equal(first.game.Settings.get().musicVolume, 0);
  first.game.Settings.setMusicVolume(0.3);
  first.game.Settings.setSfxVolume(0.25);

  // Fresh boot simulating page reload with the same localStorage
  const reloaded = boot(null, { storage });
  assert.deepEqual(plain(reloaded.game.Settings.get()), {
    musicVolume: 0.3,
    sfxVolume: 0.25,
    excluded: ['porch-light-glow']
  });
  assert.equal(reloaded.game.Settings.isTrackEnabled('porch-light-glow'), false);
  assert.equal(reloaded.game.Settings.isTrackEnabled('dusty-crate-loop'), true);
  // Startup skips the excluded default song
  assert.equal(reloaded.game.Music.currentSong(), 'dusty-crate-loop');

  reloaded.gesture();
  reloaded.game.Music.update(1 / 60, 0);
  const reloadedMusicVol = reloaded.game.Config.AUDIO.MUSIC_LEVEL * 0.3;
  assert.ok(reloaded.elements.every((el) => Math.abs(el.volume - reloadedMusicVol) < 0.01));
  assert.ok(Math.abs(reloaded.gains[0].gain.value - 0.4 * 0.25) < 1e-9, 'reloaded SFX master gain uses persisted volume');

  // Muting still overrides SFX volume until unmuted
  reloaded.game.Audio.setMuted(true);
  assert.equal(reloaded.gains[0].gain.value, 0);
  reloaded.game.Audio.setMuted(false);
  assert.ok(Math.abs(reloaded.gains[0].gain.value - 0.4 * 0.25) < 1e-9);
});

test('corrupted or throwing localStorage falls back safely without crashing', () => {
  const brokenJson = createMemoryStorage({ 'mediocrity.settings': '{not valid json' });
  const a = boot(null, { storage: brokenJson });
  assert.deepEqual(plain(a.game.Settings.get()), { musicVolume: 1, sfxVolume: 1, excluded: [] });

  const badFields = createMemoryStorage({
    'mediocrity.settings': JSON.stringify({ musicVolume: 'loud', sfxVolume: NaN, excluded: [42, 'porch-light-glow'] })
  });
  const b = boot(null, { storage: badFields });
  assert.deepEqual(plain(b.game.Settings.get()), { musicVolume: 1, sfxVolume: 1, excluded: ['porch-light-glow'] });

  const throwingStorage = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); }
  };
  const c = boot(null, { storage: throwingStorage });
  c.game.Settings.setMusicVolume(0.6);
  assert.equal(c.game.Settings.get().musicVolume, 0.6);
});

test('excluded tracks are skipped by Music.next(), loop wrap-around, and rotation fallback', () => {
  const storage = createMemoryStorage();
  const { game, elements, gesture } = boot(null, { storage });
  gesture();
  game.Settings.setTrackEnabled('midnight-hangang', false);
  game.Settings.setTrackEnabled('seoul-loop', false);

  // With two tracks enabled, next() alternates between them
  assert.equal(game.Music.currentSong(), 'porch-light-glow');
  assert.equal(game.Music.next(), true);
  assert.equal(game.Music.currentSong(), 'dusty-crate-loop');
  assert.equal(game.Music.next(), true);
  assert.equal(game.Music.currentSong(), 'porch-light-glow');

  // Exclude dusty-crate-loop: rotation skips it on both next() and loop wrap
  game.Settings.setTrackEnabled('dusty-crate-loop', false);
  assert.deepEqual(plain(game.Settings.rotation()).map((s) => s.id), ['porch-light-glow']);
  assert.equal(game.Music.next(), true);
  assert.equal(game.Music.currentSong(), 'porch-light-glow');

  // Add a third song to verify skipping a middle excluded track jumps directly from 1 -> 3 -> 1
  const sampleStems = game.Songs.byId('porch-light-glow').stems;
  game.Songs.list.push({ id: 'third-track', title: 'Third Track', stems: sampleStems });
  assert.deepEqual(plain(game.Settings.rotation()).map((s) => s.id), ['porch-light-glow', 'third-track']);

  // Leader wrap-around triggers rotation and skips excluded dusty-crate-loop
  const currentLeader = elements[elements.length - 3];
  currentLeader.currentTime = 95;
  game.Music.update(1 / 60, 0);
  currentLeader.currentTime = 0.2;
  game.Music.update(1 / 60, 0);
  assert.equal(game.Music.currentSong(), 'third-track');

  // Next wraps back to porch-light-glow, still skipping dusty-crate-loop
  assert.equal(game.Music.next(), true);
  assert.equal(game.Music.currentSong(), 'porch-light-glow');

  // If every song is excluded directly, rotation falls back to all songs so music never empties
  for (const song of game.Songs.list) {
    game.Settings.setTrackEnabled(song.id, false);
  }
  assert.equal(game.Settings.rotation().length, game.Songs.list.length);
});
