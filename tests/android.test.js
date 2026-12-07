'use strict';

// Run from the project folder:  node --test tests/android.test.js
// Checks the Android wrapper (android/) without needing the Android SDK:
// the build packages every file the game loads, and the injected lifecycle
// shim pauses/resumes audio and maps the phone's Back button to the menus.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const SHIM = 'android/app/src/main/res/raw/lifecycle_shim.js';

function includePatterns() {
  const gradle = read('android/app/build.gradle');
  return [...gradle.matchAll(/^\s*include '([^']+)'/gm)].map((m) => m[1]);
}

function globToRegExp(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*');
  return new RegExp('^' + escaped + '$');
}

function isPackaged(file) {
  return includePatterns().some((p) => globToRegExp(p).test(file));
}

test('build packages index.html, styles.css and every script tag', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length >= 14);
  assert.ok(isPackaged('index.html'));
  for (const ref of refs) {
    assert.ok(isPackaged(ref), ref + ' is not copied into the APK');
    assert.ok(fs.existsSync(path.join(ROOT, ref)), ref + ' is missing');
  }
});

test('build packages every asset path named in the game code', () => {
  const files = fs.readdirSync(path.join(ROOT, 'js')).map((f) => 'js/' + f);
  const found = new Set();
  for (const file of files) {
    for (const m of read(file).matchAll(/'(assets\/[^']+\.(?:png|jpg|m4a|mp3|ogg|wav))'/g)) {
      found.add(m[1]);
    }
  }
  // Song stems are built as DIR + name in songs.js.
  const songs = read('js/songs.js');
  const dir = /var DIR = '([^']+)'/.exec(songs)[1];
  for (const m of songs.matchAll(/src: DIR \+ '([^']+)'/g)) {
    found.add(dir + m[1]);
  }
  assert.ok(found.size >= 3);
  for (const asset of found) {
    assert.ok(isPackaged(asset), asset + ' is not copied into the APK');
    assert.ok(fs.existsSync(path.join(ROOT, asset)), asset + ' is missing');
  }
});

function bootShim(app) {
  class FakeAudio {
    constructor(src) { this.src = src; this.paused = true; this.plays = 0; }
    play() { this.paused = false; this.plays += 1; return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  class FakeContext {
    constructor() { this.state = 'running'; }
    suspend() { this.state = 'suspended'; }
    resume() { this.state = 'running'; }
  }
  const window = {
    Audio: FakeAudio,
    AudioContext: FakeContext,
    Mediocrity: app ? { app } : undefined
  };
  window.window = window;
  window.document = { querySelectorAll: () => [] };
  vm.createContext(window);
  vm.runInContext(read(SHIM), window);
  return { window, FakeAudio };
}

test('shim pauses only playing audio and resumes exactly those', () => {
  const { window, FakeAudio } = bootShim();
  const playing = new window.Audio('a.m4a');
  const idle = new window.Audio();
  assert.ok(playing instanceof FakeAudio);
  playing.play();
  const ctx = new window.AudioContext();

  window.__mediocrityAndroid.pause();
  assert.equal(playing.paused, true);
  assert.equal(ctx.state, 'suspended');

  window.__mediocrityAndroid.resume();
  assert.equal(playing.paused, false);
  assert.equal(idle.paused, true);
  assert.equal(ctx.state, 'running');

  // A second resume does not restart anything.
  window.__mediocrityAndroid.resume();
  assert.equal(playing.plays, 2);
});

test('shim Back goes back a screen, and reports false on the title', () => {
  let screen = 'game';
  const app = {
    screens: {
      canGoBack: () => screen !== 'title',
      back: () => { screen = 'title'; return true; }
    }
  };
  const { window } = bootShim(app);
  assert.equal(window.__mediocrityAndroid.back(), true);
  assert.equal(screen, 'title');
  assert.equal(window.__mediocrityAndroid.back(), false);
});

test('shim Back is safe before the game has booted', () => {
  const { window } = bootShim();
  assert.equal(window.__mediocrityAndroid.back(), false);
});

test('activity is locked to landscape and survives rotation', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  assert.match(manifest, /android:screenOrientation="sensorLandscape"/);
  assert.match(manifest, /android:configChanges="[^"]*orientation[^"]*"/);
});

test('liveWallpaper build option defaults off and configures a separate variant', () => {
  const props = read('android/gradle.properties');
  assert.match(props, /^liveWallpaper=false\s*$/m);

  const gradle = read('android/app/build.gradle');
  assert.match(gradle, /gradleProperty\('liveWallpaper'\)/);
  assert.match(gradle, /applicationId 'com\.mediocrity\.game'/);
  assert.match(gradle, /versionName '1\.0'/);
  assert.match(gradle, /if \(liveWallpaperEnabled\)/);
  assert.match(gradle, /applicationIdSuffix '\.wallpaper'/);
  assert.match(gradle, /versionNameSuffix '-wallpaper'/);
  assert.match(gradle, /resValue 'string', 'app_name', 'Mediocrity Wallpaper'/);
});

test('wallpaper service and metadata exist only in the liveWallpaper variant', () => {
  const mainManifest = read('android/app/src/main/AndroidManifest.xml');
  assert.doesNotMatch(mainManifest, /ZenWallpaperService/);
  assert.doesNotMatch(mainManifest, /BIND_WALLPAPER/);
  assert.doesNotMatch(mainManifest, /android\.service\.wallpaper\.WallpaperService/);

  const wallpaperManifest = read('android/app/src/liveWallpaper/AndroidManifest.xml');
  assert.match(wallpaperManifest, /android:name="com\.mediocrity\.game\.ZenWallpaperService"/);
  assert.match(wallpaperManifest, /android:exported="true"/);
  assert.match(wallpaperManifest, /android:permission="android\.permission\.BIND_WALLPAPER"/);
  assert.match(wallpaperManifest, /android:name="android\.service\.wallpaper\.WallpaperService"/);
  assert.match(wallpaperManifest, /android:name="android\.service\.wallpaper"/);
  assert.match(wallpaperManifest, /android:resource="@xml\/wallpaper"/);

  const wallpaperXml = read('android/app/src/liveWallpaper/res/xml/wallpaper.xml');
  assert.match(wallpaperXml, /<wallpaper\b/);
  assert.match(wallpaperXml, /android:thumbnail="@mipmap\/ic_launcher"/);
  assert.match(
    wallpaperXml,
    /android:settingsActivity="com\.mediocrity\.game\.WallpaperSettingsActivity"/
  );
  assert.ok(fs.existsSync(path.join(ROOT, 'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml')));
});

test('wallpaper hide/show pauses and resumes real Music stems and AudioContext via the shim', () => {
  const listeners = {};
  const audioInstances = [];
  const contexts = [];

  class FakeAudio {
    constructor(src) {
      this.src = src || '';
      this.paused = true;
      this.plays = 0;
      this.seeks = 0;
      this._currentTime = 0;
      this.duration = 120;
      this.readyState = 4;
      this.seeking = false;
      this.volume = 1;
      audioInstances.push(this);
    }
    get currentTime() { return this._currentTime; }
    set currentTime(v) { this.seeks += 1; this._currentTime = v; }
    play() { this.paused = false; this.plays += 1; return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute(attr) { if (attr === 'src') { this.src = ''; } }
  }

  class FakeAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.sampleRate = 100;
      this.destination = {};
      contexts.push(this);
    }
    suspend() { this.state = 'suspended'; }
    resume() { this.state = 'running'; }
    createGain() {
      return {
        connect() {},
        gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }
      };
    }
    createBuffer() { return { getChannelData: () => new Float32Array(100) }; }
  }

  const win = {
    Audio: FakeAudio,
    AudioContext: FakeAudioContext,
    location: { search: '?wallpaper=1' },
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); }
  };
  win.window = win;
  win.document = { querySelectorAll: () => [] };
  vm.createContext(win);

  // Inject lifecycle shim at document start, then load the game's audio scripts.
  vm.runInContext(read(SHIM), win, { filename: SHIM });
  for (const file of ['js/config.js', 'js/sound.js', 'js/songs.js', 'js/music.js']) {
    vm.runInContext(read(file), win, { filename: file });
  }

  assert.equal(win.Mediocrity.Config.ZEN.NO_DROPS, true);
  assert.equal(audioInstances.length, 3);
  assert.ok(audioInstances.every((el) => el.paused));

  // Start playback (simulates active audio in the WebView).
  (listeners.pointerdown || []).forEach((fn) => fn());
  assert.ok(audioInstances.every((el) => !el.paused));
  assert.equal(contexts.length, 1);
  assert.equal(contexts[0].state, 'running');

  // Advance playback slightly; simulate small Android clock jitter (< 0.15 s).
  audioInstances[0]._currentTime = 12.0;
  audioInstances[1]._currentTime = 12.05;
  audioInstances[2]._currentTime = 11.96;
  const seeksBefore = audioInstances.map((el) => el.seeks);

  // Hide wallpaper (and repeat pause to verify idempotence).
  win.__mediocrityAndroid.pause();
  win.__mediocrityAndroid.pause();
  assert.ok(audioInstances.every((el) => el.paused));
  assert.equal(contexts[0].state, 'suspended');

  // Show wallpaper again.
  win.__mediocrityAndroid.resume();
  assert.ok(audioInstances.every((el) => !el.paused));
  assert.equal(contexts[0].state, 'running');
  assert.deepEqual(audioInstances.map((el) => el.seeks), seeksBefore, 'resume should not trigger spurious seeks');

  // Music.update after resume keeps the same song and does not seek small jitter.
  for (let i = 0; i < 65; i++) {
    win.Mediocrity.Music.update(1 / 60, 0);
  }
  assert.equal(win.Mediocrity.Music.currentSong(), 'porch-light-glow');
  assert.deepEqual(audioInstances.map((el) => el.seeks), seeksBefore);

  // Second hide/show cycle while user-paused: audio stays paused on show.
  win.Mediocrity.Music.setPaused(true);
  assert.ok(audioInstances.every((el) => el.paused));
  win.__mediocrityAndroid.pause();
  win.__mediocrityAndroid.resume();
  assert.ok(audioInstances.every((el) => el.paused), 'user-paused music must stay paused when wallpaper resumes');
});

test('ZenWallpaperService wires onVisibilityChanged to shim pause/resume and WebView timers', () => {
  const src = read('android/app/src/liveWallpaper/java/com/mediocrity/game/ZenWallpaperService.java');
  assert.match(src, /R\.raw\.lifecycle_shim/);
  assert.match(src, /onVisibilityChanged\(boolean isVisible\)/);
  assert.match(src, /webView\.onResume\(\)[\s\S]*?webView\.resumeTimers\(\)[\s\S]*?__mediocrityAndroid\.resume\(\)/);
  assert.match(src, /__mediocrityAndroid\.pause\(\)[\s\S]*?webView\.onPause\(\)[\s\S]*?webView\.pauseTimers\(\)/);
});
