'use strict';

// Run from the project folder:  node tests/screens.test.js
// Boots the full UI stack (renderer, input, hud, main) in a vm context with a
// lightweight DOM & canvas stub to test the screen manager, title menu copy,
// mouse/touch/keyboard navigation, back stack, and mode-gated game loop.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));

function parseMenuCopy() {
  const map = {};
  for (const line of read('notes/menu_copy.md').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const idx = trimmed.indexOf(':');
    assert.ok(idx > 0, 'invalid menu_copy line: ' + line);
    map[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
  }
  return map;
}

function createFakeElement(tagName, id, ownerDocument) {
  const listeners = {};
  const attrs = {};
  const el = {
    tagName: tagName.toUpperCase(),
    id: id || '',
    className: '',
    style: {},
    hidden: false,
    disabled: false,
    tabIndex: 0,
    children: [],
    parentNode: null,
    ownerDocument,
    focused: false,
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) {
      if (!listeners[type]) return;
      listeners[type] = listeners[type].filter((f) => f !== fn);
    },
    dispatch(type, event) {
      const ev = Object.assign({
        type,
        target: el,
        cancelable: true,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; }
      }, event || {});
      for (const fn of (listeners[type] || []).slice()) {
        fn(ev);
      }
      return ev;
    },
    appendChild(child) {
      child.parentNode = el;
      el.children.push(child);
      return child;
    },
    removeChild(child) {
      const i = el.children.indexOf(child);
      if (i >= 0) el.children.splice(i, 1);
      child.parentNode = null;
      return child;
    },
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentNode;
      }
      return false;
    },
    closest(selector) {
      let cur = el;
      while (cur) {
        if (selector.includes('button') && cur.tagName === 'BUTTON') return cur;
        if (selector.includes('.hud-root') && String(cur.className).includes('hud-root')) return cur;
        if (selector.includes('#hud-root') && cur.id === 'hud-root') return cur;
        cur = cur.parentNode;
      }
      return null;
    },
    focus() {
      ownerDocument.activeElement = el;
      el.focused = true;
      el.dispatch('focus', {});
    },
    click() {
      if (el.disabled) return;
      el.dispatch('click', {});
    }
  };
  return el;
}

function createMemoryStorage(initial) {
  const store = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, val) { store.set(key, String(val)); },
    removeItem(key) { store.delete(key); },
    clear() { store.clear(); }
  };
}

function bootUI(options) {
  const opts = options || {};
  const width = opts.width || 1280;
  const height = opts.height || 720;
  const withPointerEvents = opts.pointerEvents !== false;
  const withAudio = Boolean(opts.withAudio);
  const winListeners = {};
  const drawnText = [];
  const openedLinks = [];
  const frames = [];
  const audioElements = [];
  const audioGains = [];
  let nextRafId = 1;
  let canceledRafIds = [];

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
    audioElements.push(el);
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
        audioGains.push(g);
        return g;
      },
      createOscillator: node,
      createBufferSource: node,
      createBiquadFilter: node,
      createBuffer: () => ({ getChannelData: () => new Float32Array(100) })
    };
  }

  function makeCtx(recordText) {
    const stub = new Proxy(function () {}, {
      get: (target, key) => {
        if (key === Symbol.toPrimitive) return () => 0;
        if (recordText && key === 'fillText') {
          return (text, x, y) => { drawnText.push({ text: String(text), x, y }); };
        }
        return stub;
      },
      set: () => true,
      apply: () => stub
    });
    return stub;
  }

  const doc = {
    readyState: 'complete',
    hidden: false,
    activeElement: null,
    addEventListener() {},
    removeEventListener() {}
  };

  const appEl = createFakeElement('div', 'app', doc);
  const hudRoot = createFakeElement('div', 'hud-root', doc);
  hudRoot.className = 'hud-root';
  const screenRoot = createFakeElement('div', 'screen-root', doc);
  screenRoot.className = 'hud-root';

  const gameCanvas = createFakeElement('canvas', 'game-canvas', doc);
  gameCanvas.width = 0;
  gameCanvas.height = 0;
  const mainCtx = makeCtx(true);
  gameCanvas.getContext = () => mainCtx;
  gameCanvas.getBoundingClientRect = () => ({ left: 0, top: 0, width, height });
  gameCanvas.parentElement = { getBoundingClientRect: () => ({ width, height }) };

  appEl.appendChild(gameCanvas);
  appEl.appendChild(hudRoot);
  appEl.appendChild(screenRoot);

  doc.getElementById = (id) => {
    if (id === 'app') return appEl;
    if (id === 'game-canvas') return gameCanvas;
    if (id === 'hud-root') return hudRoot;
    if (id === 'screen-root') return screenRoot;
    return null;
  };
  doc.createElement = (tag) => {
    const el = createFakeElement(tag, '', doc);
    if (tag.toLowerCase() === 'canvas') {
      el.width = 0;
      el.height = 0;
      const offCtx = makeCtx(false);
      el.getContext = () => offCtx;
    }
    return el;
  };

  const globals = {
    innerWidth: width,
    innerHeight: height,
    devicePixelRatio: 1,
    performance: { now: () => Date.now() },
    getComputedStyle: () => ({ paddingTop: '0px', paddingRight: '0px', paddingBottom: '0px', paddingLeft: '0px' }),
    open(...args) { openedLinks.push(args); },
    addEventListener(type, fn) { (winListeners[type] = winListeners[type] || []).push(fn); },
    removeEventListener(type, fn) {
      if (!winListeners[type]) return;
      winListeners[type] = winListeners[type].filter((f) => f !== fn);
    },
    requestAnimationFrame(fn) {
      const id = nextRafId++;
      frames.push({ id, fn });
      return id;
    },
    cancelAnimationFrame(id) {
      canceledRafIds.push(id);
    },
    location: { search: opts.search || '' },
    document: doc
  };
  if (opts.storage) {
    globals.localStorage = opts.storage;
  }
  if (withAudio) {
    globals.Audio = FakeAudio;
    globals.AudioContext = FakeAudioContext;
  }
  const context = vm.createContext(globals);
  if (withPointerEvents) {
    context.PointerEvent = function PointerEvent() {};
  }
  context.window = context;

  const files = [
    'js/config.js',
    'js/data.js',
    'js/physics.js',
    'js/scheduler.js',
    'js/crowd.js',
    'js/renderer.js',
    'js/input.js',
    'js/hud.js',
    ...(withAudio ? ['js/sound.js', 'js/songs.js', 'js/music.js', 'js/jukebox.js'] : []),
    'js/main.js'
  ];
  for (const file of files) {
    vm.runInContext(read(file), context, { filename: file });
  }

  function dispatchWindow(type, event) {
    const ev = Object.assign({
      type,
      target: doc.activeElement || gameCanvas,
      cancelable: true,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; }
    }, event || {});
    for (const fn of (winListeners[type] || []).slice()) {
      fn(ev);
    }
    return ev;
  }

  function clearDrawnText() {
    drawnText.length = 0;
  }

  function stepFrame(timestamp) {
    const next = frames.shift();
    assert.ok(next, 'expected a scheduled animation frame');
    next.fn(timestamp);
  }

  return {
    Mediocrity: context.Mediocrity,
    app: context.Mediocrity.app,
    state: context.Mediocrity.app.state,
    screens: context.Mediocrity.app.screens,
    appEl,
    gameCanvas,
    hudRoot,
    screenRoot,
    drawnText,
    openedLinks,
    audioElements,
    audioGains,
    clearDrawnText,
    frames,
    canceledRafIds,
    dispatchWindow,
    stepFrame
  };
}

test('boots onto title screen without starting the game loop, using copy from notes/menu_copy.md', () => {
  const copy = parseMenuCopy();
  const ui = bootUI();

  assert.equal(ui.screens.getCurrent(), 'title');
  assert.equal(ui.state.running, false);
  assert.equal(ui.frames.length, 0, 'game loop must not schedule rAF on title screen');
  assert.equal(ui.screens.canGoBack(), false);
  assert.equal(ui.screens.back(), false, 'back on title is a safe no-op');
  assert.equal(ui.appEl.getAttribute('data-screen'), 'title');

  // Four buttons in #screen-root, no Back button
  assert.equal(ui.screenRoot.children.length, 4);
  const ids = ui.screenRoot.children.map((b) => b.getAttribute('data-screen-button'));
  assert.deepEqual(ids, ['zen', 'arcade', 'settings', 'credits']);
  assert.equal(ui.hudRoot.hidden, true, 'gameplay HUD hidden on title screen');

  // Rendered canvas text contains all 4 labels and descriptions from notes/menu_copy.md
  const texts = ui.drawnText.map((entry) => entry.text);
  for (const key of [
    'title_zen', 'desc_zen',
    'title_arcade', 'desc_arcade',
    'title_settings', 'desc_settings',
    'title_credits', 'desc_credits'
  ]) {
    assert.ok(texts.includes(copy[key]), `missing "${copy[key]}" (${key}) in title render`);
  }
  assert.ok(!texts.includes(copy.back), 'title screen must not render a Back button');
});

test('mouse clicks navigate from title to every menu screen and Back to title', () => {
  const copy = parseMenuCopy();
  const ui = bootUI();

  const targets = [
    { id: 'zen', title: copy.title_zen, desc: copy.desc_zen },
    { id: 'arcade', title: copy.title_arcade, desc: copy.desc_arcade },
    { id: 'settings', title: copy.title_settings, desc: copy.desc_settings },
    { id: 'credits', title: copy.title_credits, desc: copy.credits_thanks }
  ];

  for (const target of targets) {
    const btn = ui.screenRoot.children.find((b) => b.getAttribute('data-screen-button') === target.id);
    assert.ok(btn, `missing title button for ${target.id}`);

    ui.clearDrawnText();
    btn.click();

    assert.equal(ui.screens.getCurrent(), target.id);
    assert.equal(ui.state.running, false, `game loop stays stopped on ${target.id}`);
    assert.equal(ui.frames.length, 0);
    assert.equal(ui.screens.canGoBack(), true);

    const texts = ui.drawnText.map((entry) => entry.text);
    assert.ok(texts.includes(target.title), `missing title on ${target.id}`);
    assert.ok(texts.includes(target.desc), `missing description on ${target.id}`);
    assert.ok(texts.includes(copy.back), `missing Back label on ${target.id}`);

    const backBtn = ui.screenRoot.children.find((b) => b.getAttribute('data-screen-button') === 'back');
    assert.ok(backBtn, `missing Back DOM button on ${target.id}`);
    backBtn.click();

    assert.equal(ui.screens.getCurrent(), 'title');
    assert.equal(ui.screens.canGoBack(), false);
  }
});

test('credits display the helper placeholder and open both links with noopener', () => {
  const copy = parseMenuCopy();
  const ui = bootUI({ width: 360, height: 640 });
  ui.screens.go('credits');

  const items = ui.Mediocrity.HUD.getScreenLayout().items;
  const helper = ui.drawnText.find((entry) => entry.text === copy.credits_helpers);
  assert.ok(helper && helper.y > items[1].y + items[1].h, 'helper credits appear below the links');

  const links = [
    ['credits-site', copy.credits_site, 'https://appsbydan.com'],
    ['credits-donate', copy.credits_donate, 'https://buymeacoffee.com/appsbydan']
  ];
  links.forEach(([id, label, href], index) => {
    const anchor = ui.screenRoot.children.find((el) => el.getAttribute('data-screen-button') === id);
    assert.equal(anchor.tagName, 'A');
    assert.equal(anchor.getAttribute('aria-label'), label);
    assert.equal(anchor.getAttribute('href'), href);
    assert.equal(anchor.getAttribute('target'), '_blank');
    assert.equal(anchor.getAttribute('rel'), 'noopener');
    assert.ok(ui.drawnText.some((entry) => entry.text === label));
    assert.equal(anchor.dispatch('click').defaultPrevented, false, 'anchor clicks use native navigation');
    assert.equal(ui.openedLinks.length, index, 'anchor clicks do not use the fallback');
    const enter = ui.dispatchWindow('keydown', { key: 'Enter', target: anchor });
    assert.equal(enter.defaultPrevented, false, 'focused anchors use native Enter activation');
    assert.equal(ui.openedLinks.length, index, 'native Enter does not use the fallback');
    assert.equal(ui.screens.activateButton(index), true);
    assert.deepEqual(ui.openedLinks[index], [href, '_blank', 'noopener']);
  });
  assert.equal(ui.screens.getCurrent(), 'credits');
});

test('keyboard arrows and Enter navigate title menu to each screen and back without double-firing', () => {
  const ui = bootUI();

  assert.equal(ui.state.menuFocusIndex, 0);

  // Press Enter on index 0 -> Zen Mode
  let ev = ui.dispatchWindow('keydown', { key: 'Enter' });
  assert.equal(ev.defaultPrevented, true, 'Enter prevents duplicate native button click');
  assert.equal(ui.screens.getCurrent(), 'zen');

  // Zen lists the theme first, then Back: ArrowDown, Enter -> returns to title at remembered index 0
  ui.dispatchWindow('keydown', { key: 'ArrowDown' });
  ui.dispatchWindow('keydown', { key: 'Enter' });
  assert.equal(ui.screens.getCurrent(), 'title');
  assert.equal(ui.state.menuFocusIndex, 0);

  // ArrowDown -> Arcade (1), Enter -> arcade, ArrowUp wraps to Back
  ui.dispatchWindow('keydown', { key: 'ArrowDown' });
  assert.equal(ui.state.menuFocusIndex, 1);
  ui.dispatchWindow('keydown', { key: 'Enter' });
  assert.equal(ui.screens.getCurrent(), 'arcade');
  ui.dispatchWindow('keydown', { key: 'ArrowUp' });
  ui.dispatchWindow('keydown', { key: 'Enter' });
  assert.equal(ui.screens.getCurrent(), 'title');

  // ArrowRight -> Settings (2), Enter -> settings, Escape -> title
  ui.dispatchWindow('keydown', { key: 'ArrowRight' });
  assert.equal(ui.state.menuFocusIndex, 2);
  ui.dispatchWindow('keydown', { key: 'Enter' });
  assert.equal(ui.screens.getCurrent(), 'settings');
  ui.dispatchWindow('keydown', { key: 'Escape' });
  assert.equal(ui.screens.getCurrent(), 'title');

  // ArrowDown -> Credits (3), ArrowDown wraps to Zen (0), ArrowUp wraps back to Credits (3)
  ui.dispatchWindow('keydown', { key: 'ArrowDown' });
  assert.equal(ui.state.menuFocusIndex, 3);
  ui.dispatchWindow('keydown', { key: 'ArrowDown' });
  assert.equal(ui.state.menuFocusIndex, 0);
  ui.dispatchWindow('keydown', { key: 'ArrowUp' });
  assert.equal(ui.state.menuFocusIndex, 3);
  ui.dispatchWindow('keydown', { key: 'Enter' });
  assert.equal(ui.screens.getCurrent(), 'credits');

  // ArrowUp wraps past the links to Back, then Enter returns to title.
  ui.dispatchWindow('keydown', { key: 'ArrowUp' });
  ui.dispatchWindow('keydown', { key: 'Enter' });
  assert.equal(ui.screens.getCurrent(), 'title');
});

test('touch taps on canvas navigate to placeholder screens and back (PointerEvent and TouchEvent)', () => {
  // 1. PointerEvent touch path
  const uiPointer = bootUI({ pointerEvents: true });
  const titleMetrics = uiPointer.Mediocrity.HUD.getScreenLayout();
  const arcadeBox = titleMetrics.items.find((item) => item.button.id === 'arcade');
  assert.ok(arcadeBox);

  uiPointer.gameCanvas.dispatch('pointerdown', {
    pointerType: 'touch',
    pointerId: 7,
    clientX: arcadeBox.x + arcadeBox.w * 0.5,
    clientY: arcadeBox.y + arcadeBox.h * 0.5
  });
  assert.equal(uiPointer.screens.getCurrent(), 'title', 'touch activates on lift');
  uiPointer.dispatchWindow('pointerup', {
    pointerType: 'touch',
    pointerId: 7,
    clientX: arcadeBox.x + arcadeBox.w * 0.5,
    clientY: arcadeBox.y + arcadeBox.h * 0.5
  });
  assert.equal(uiPointer.screens.getCurrent(), 'arcade');

  const arcadeMetrics = uiPointer.Mediocrity.HUD.getScreenLayout();
  const backBox = arcadeMetrics.back;
  uiPointer.gameCanvas.dispatch('pointerdown', {
    pointerType: 'touch',
    pointerId: 8,
    clientX: backBox.x + backBox.w * 0.5,
    clientY: backBox.y + backBox.h * 0.5
  });
  uiPointer.dispatchWindow('pointerup', {
    pointerType: 'touch',
    pointerId: 8,
    clientX: backBox.x + backBox.w * 0.5,
    clientY: backBox.y + backBox.h * 0.5
  });
  assert.equal(uiPointer.screens.getCurrent(), 'title');

  // 2. TouchEvent fallback path (when PointerEvent is absent)
  const uiTouch = bootUI({ pointerEvents: false });
  const creditsBox = uiTouch.Mediocrity.HUD.getScreenLayout().items.find((item) => item.button.id === 'credits');
  assert.ok(creditsBox);
  const cx = creditsBox.x + creditsBox.w * 0.5;
  const cy = creditsBox.y + creditsBox.h * 0.5;

  uiTouch.gameCanvas.dispatch('touchstart', {
    touches: [{ identifier: 1, clientX: cx, clientY: cy }],
    changedTouches: [{ identifier: 1, clientX: cx, clientY: cy }]
  });
  uiTouch.dispatchWindow('touchend', {
    touches: [],
    changedTouches: [{ identifier: 1, clientX: cx, clientY: cy }]
  });
  assert.equal(uiTouch.screens.getCurrent(), 'credits');
});

test('Arcade menu uses the specified copy and starts each difficulty with its configured crowd', () => {
  const ui = bootUI();
  const { Config } = ui.Mediocrity;
  const copy = parseMenuCopy();
  const button = (id) => ui.screenRoot.children.find((b) => b.getAttribute('data-screen-button') === id);

  ui.clearDrawnText();
  button('arcade').click();
  assert.equal(ui.state.running, false);
  assert.deepEqual(ui.screenRoot.children.map((b) => b.getAttribute('data-screen-button')),
    ['easy', 'medium', 'hard', 'back']);
  const texts = ui.drawnText.map((entry) => entry.text);
  for (const key of ['easy', 'easy_desc', 'medium', 'medium_desc', 'hard', 'hard_desc', 'back']) {
    assert.ok(texts.includes(copy[key]), key);
  }

  for (const difficulty of ['hard', 'easy', 'medium']) {
    button(difficulty).click();
    assert.equal(ui.screens.getCurrent(), 'game');
    assert.equal(ui.state.running, true);
    assert.equal(ui.state.mode, 'arcade');
    assert.equal(ui.state.modeOptions.difficulty, difficulty);
    const tuning = Config.ARCADE[difficulty];
    const { crowd, physics } = ui.state;
    assert.equal(crowd.figures.length, 2 * tuning.sizePerSide);
    assert.equal(crowd.figures.filter((figure) => figure.x < 0).length, tuning.sizePerSide);
    assert.equal(physics.crowd, crowd.figures);
    assert.ok(crowd.timeToNextWave >= Config.CROWD.WAVE_INTERVAL_MIN_SEC * tuning.waveIntervalScale);
    assert.ok(crowd.timeToNextWave <= Config.CROWD.WAVE_INTERVAL_MAX_SEC * tuning.waveIntervalScale);
    assert.ok(crowd.figures.every((figure) => figure.speed === Config.CROWD.CASUAL_WALK_SPEED * tuning.speedScale));
    assert.ok(crowd.figures.every((figure) => figure.mass === tuning.residentMass));
    assert.equal(physics.params.SPRING_K, tuning.springK);
    assert.equal(physics.params.DAMPING_C, tuning.dampingC);
    assert.ok(Math.abs(physics.params.TIPPING_POINT_RAD - tuning.tippingDeg * Math.PI / 180) < 1e-12);
    assert.equal(physics.leanSeconds, tuning.levelSeconds);

    physics.theta = physics.params.TIPPING_POINT_RAD + 0.05;
    ui.app.stepOnce();
    assert.equal(physics.mode, 'soft_reset');
    button('back').click();
    assert.equal(ui.screens.getCurrent(), 'arcade');
    assert.equal(ui.state.running, false);
  }

  button('back').click();
  button('zen').click();
  button('theme-everyday_desk').click();
  assert.equal(ui.state.crowd.figures.length, 2 * Config.CROWD.SIZE_PER_SIDE);
  const { physics } = ui.state;
  // Zen goes back to the default beam and resident weight after Arcade
  assert.equal(physics.params.SPRING_K, Config.PHYSICS.SPRING_K);
  assert.equal(physics.params.DAMPING_C, Config.PHYSICS.DAMPING_C);
  assert.equal(physics.params.TIPPING_POINT_RAD, Config.PHYSICS.TIPPING_POINT_RAD);
  assert.equal(physics.leanSeconds, 0);
  assert.ok(ui.state.crowd.figures.every((figure) => figure.mass === Config.CROWD.SILHOUETTE_MASS));
  const resetCount = physics.softResetCount;
  physics.theta = physics.params.TIPPING_POINT_RAD + 0.05;
  ui.app.stepOnce();
  assert.equal(physics.softResetCount, resetCount);
  assert.ok(physics.theta <= physics.params.TIPPING_POINT_RAD * Config.ZEN.MAX_TILT_FRACTION);
});

test('game loop runs only when a mode is started and stops when navigating back', () => {
  const ui = bootUI();

  // Calling app.start() on title screen does not start the game loop
  assert.equal(ui.app.start(), false);
  assert.equal(ui.state.running, false);
  assert.equal(ui.frames.length, 0);

  // Navigate title -> zen -> startMode('zen') -> game
  ui.screens.go('zen');
  assert.equal(ui.state.running, false);
  assert.equal(ui.frames.length, 0);

  assert.equal(ui.app.startMode('zen'), true);
  assert.equal(ui.screens.getCurrent(), 'game');
  assert.equal(ui.state.mode, 'zen');
  assert.equal(ui.state.running, true);
  assert.equal(ui.hudRoot.hidden, false);
  assert.equal(ui.frames.length, 1);

  // Game loop advances physics & elapsed time
  ui.stepFrame(16);
  ui.stepFrame(40);
  assert.ok(ui.state.ticks >= 1);
  assert.ok(ui.state.elapsed > 0);

  // Back button on game screen stops the loop and returns to previous screen (zen)
  const backBtn = ui.screenRoot.children.find((b) => b.getAttribute('data-screen-button') === 'back');
  assert.ok(backBtn, 'game screen must have a Back button');
  backBtn.click();

  assert.equal(ui.screens.getCurrent(), 'zen');
  assert.equal(ui.state.running, false);
  assert.ok(ui.canceledRafIds.length >= 1, 'cancelAnimationFrame called on leaving game');
  assert.equal(ui.hudRoot.hidden, true);

  // Back again returns to title
  ui.screens.back();
  assert.equal(ui.screens.getCurrent(), 'title');
});

test('gameplay drop, wheel and number-key inputs are ignored on menu screens', () => {
  const ui = bootUI();

  // Number keys 1/2/3 do not change tier on title
  const initialTier = ui.state.selectedTier;
  ui.dispatchWindow('keydown', { key: '3', code: 'Digit3' });
  assert.equal(ui.state.selectedTier, initialTier);

  // Wheel does not cycle tier on title
  ui.gameCanvas.dispatch('wheel', { deltaY: 120, deltaMode: 0 });
  assert.equal(ui.state.selectedTier, initialTier);

  // Clicking empty canvas area does not drop an object on title
  ui.gameCanvas.dispatch('pointerdown', { pointerType: 'mouse', button: 0, clientX: 20, clientY: 20 });
  assert.equal(ui.state.physics.objects.length, 0);

  // Once a mode starts, gameplay input works normally
  ui.app.startMode('arcade');
  ui.dispatchWindow('keydown', { key: '3', code: 'Digit3' });
  assert.equal(ui.state.selectedTier, 'heavy');
  ui.gameCanvas.dispatch('pointerdown', { pointerType: 'mouse', button: 0, clientX: 640, clientY: 300 });
  assert.equal(ui.state.physics.objects.length, 1);
});

test('title and back button layouts fit cleanly within viewport on portrait and landscape sizes', () => {
  const sizes = [
    [320, 480],
    [375, 667],
    [640, 360],
    [1280, 720]
  ];
  for (const [w, h] of sizes) {
    const ui = bootUI({ width: w, height: h });
    const titleLayout = ui.Mediocrity.HUD.getScreenLayout();
    assert.equal(titleLayout.items.length, 4, `${w}x${h} title button count`);
    for (let i = 0; i < titleLayout.items.length; i++) {
      const box = titleLayout.items[i];
      assert.ok(box.x >= 0 && box.x + box.w <= w, `${w}x${h} title button ${i} x bounds`);
      assert.ok(box.y >= 0 && box.y + box.h <= h, `${w}x${h} title button ${i} y bounds`);
      if (i > 0) {
        const prev = titleLayout.items[i - 1];
        assert.ok(box.y >= prev.y + prev.h, `${w}x${h} title buttons must not overlap`);
      }
    }

    // Check game screen Back button does not overlap mute button
    ui.app.startMode('zen');
    const gameBack = ui.Mediocrity.HUD.getScreenLayout().back;
    const hudMetrics = ui.Mediocrity.HUD.computeMetrics(ui.app.getLayout());
    assert.ok(gameBack.x >= hudMetrics.mute.x + hudMetrics.mute.w, `${w}x${h} game Back clear of mute`);
    assert.ok(gameBack.x + gameBack.w <= w, `${w}x${h} game Back within viewport`);
  }
});

test('Back works from every non-title screen including Zen game, Arcade game, Settings and Credits', () => {
  const storage = createMemoryStorage();
  const ui = bootUI({ withAudio: true, storage });
  const button = (id) => ui.screenRoot.children.find((b) => b.getAttribute('data-screen-button') === id);

  assert.equal(ui.screens.getCurrent(), 'title');
  assert.equal(ui.screens.canGoBack(), false);
  assert.equal(button('back'), undefined);

  // title -> zen -> game -> Back (zen) -> Back (title)
  button('zen').click();
  assert.equal(ui.screens.getCurrent(), 'zen');
  assert.deepEqual(plain(ui.screens.getHistory()), ['title']);
  assert.equal(ui.screens.canGoBack(), true);
  assert.ok(button('back'));

  button('theme-everyday_desk').click();
  assert.equal(ui.screens.getCurrent(), 'game');
  assert.equal(ui.state.running, true);
  assert.deepEqual(plain(ui.screens.getHistory()), ['title', 'zen']);
  assert.ok(button('back'));

  button('back').click();
  assert.equal(ui.screens.getCurrent(), 'zen');
  assert.equal(ui.state.running, false);
  assert.deepEqual(plain(ui.screens.getHistory()), ['title']);

  button('back').click();
  assert.equal(ui.screens.getCurrent(), 'title');
  assert.deepEqual(plain(ui.screens.getHistory()), []);

  // title -> arcade -> each difficulty -> game -> Back (arcade) -> Back (title)
  button('arcade').click();
  assert.equal(ui.screens.getCurrent(), 'arcade');
  assert.deepEqual(plain(ui.screens.getHistory()), ['title']);

  for (const difficulty of ['easy', 'medium', 'hard']) {
    button(difficulty).click();
    assert.equal(ui.screens.getCurrent(), 'game');
    assert.equal(ui.state.running, true);
    assert.deepEqual(plain(ui.screens.getHistory()), ['title', 'arcade']);
    button('back').click();
    assert.equal(ui.screens.getCurrent(), 'arcade');
    assert.equal(ui.state.running, false);
  }
  button('back').click();
  assert.equal(ui.screens.getCurrent(), 'title');

  // title -> settings -> Back (title), and Escape -> title
  button('settings').click();
  assert.equal(ui.screens.getCurrent(), 'settings');
  assert.equal(ui.screens.canGoBack(), true);
  assert.ok(button('back'));
  button('back').click();
  assert.equal(ui.screens.getCurrent(), 'title');

  button('settings').click();
  ui.dispatchWindow('keydown', { key: 'Escape' });
  assert.equal(ui.screens.getCurrent(), 'title');

  // title -> credits -> Back (title), and Escape -> title
  button('credits').click();
  assert.equal(ui.screens.getCurrent(), 'credits');
  assert.equal(ui.screens.canGoBack(), true);
  assert.ok(button('back'));
  button('back').click();
  assert.equal(ui.screens.getCurrent(), 'title');

  button('credits').click();
  ui.dispatchWindow('keydown', { key: 'Escape' });
  assert.equal(ui.screens.getCurrent(), 'title');
});

test('Easy, Medium and Hard commuter table defines exact progression and governs crowd behavior', () => {
  const ui = bootUI();
  const { Config, Crowd } = ui.Mediocrity;
  const { ARCADE, CROWD } = Config;

  assert.deepEqual(Object.keys(ARCADE), ['easy', 'medium', 'hard']);
  assert.deepEqual(plain(ARCADE.easy), {
    sizePerSide: 2,
    minFigures: 5,
    maxFigures: 7,
    waveIntervalScale: 1.5,
    waveSizeMax: 2,
    speedScale: 0.8,
    residentMass: Config.PHYSICS.CROWD_MASS,
    springK: 6.0,
    dampingC: 14.0,
    tippingDeg: Config.PHYSICS.TIPPING_POINT_DEG,
    levelSeconds: 120
  });
  assert.deepEqual(plain(ARCADE.medium), {
    sizePerSide: CROWD.SIZE_PER_SIDE,
    minFigures: CROWD.MIN_FIGURES,
    maxFigures: CROWD.MAX_FIGURES,
    waveIntervalScale: 1,
    waveSizeMax: CROWD.WAVE_SIZE_MAX,
    speedScale: 1,
    residentMass: 0.3,
    springK: 4.8,
    dampingC: 11.0,
    tippingDeg: 16.0,
    levelSeconds: 90
  });
  assert.deepEqual(plain(ARCADE.hard), {
    sizePerSide: 4,
    minFigures: 9,
    maxFigures: 12,
    waveIntervalScale: 0.7,
    waveSizeMax: 4,
    speedScale: 1.2,
    residentMass: 0.5,
    springK: 4.0,
    dampingC: 8.5,
    tippingDeg: 14.0,
    levelSeconds: 45
  });
  // Beam attention: heavier residents, weaker centring, less damping, earlier tip
  assert.ok(ARCADE.easy.residentMass < ARCADE.medium.residentMass && ARCADE.medium.residentMass < ARCADE.hard.residentMass);
  assert.ok(ARCADE.easy.springK > ARCADE.medium.springK && ARCADE.medium.springK > ARCADE.hard.springK);
  assert.ok(ARCADE.easy.dampingC > ARCADE.medium.dampingC && ARCADE.medium.dampingC > ARCADE.hard.dampingC);
  assert.ok(ARCADE.easy.tippingDeg > ARCADE.medium.tippingDeg && ARCADE.medium.tippingDeg > ARCADE.hard.tippingDeg);
  assert.ok(ARCADE.easy.levelSeconds > ARCADE.medium.levelSeconds && ARCADE.medium.levelSeconds > ARCADE.hard.levelSeconds);

  // Strict difficulty progression: Easy < Medium < Hard for counts/speed, inverse for wave interval
  assert.ok(ARCADE.easy.sizePerSide < ARCADE.medium.sizePerSide && ARCADE.medium.sizePerSide < ARCADE.hard.sizePerSide);
  assert.ok(ARCADE.easy.minFigures < ARCADE.medium.minFigures && ARCADE.medium.minFigures < ARCADE.hard.minFigures);
  assert.ok(ARCADE.easy.maxFigures < ARCADE.medium.maxFigures && ARCADE.medium.maxFigures < ARCADE.hard.maxFigures);
  assert.ok(ARCADE.easy.waveSizeMax < ARCADE.medium.waveSizeMax && ARCADE.medium.waveSizeMax < ARCADE.hard.waveSizeMax);
  assert.ok(ARCADE.easy.speedScale < ARCADE.medium.speedScale && ARCADE.medium.speedScale < ARCADE.hard.speedScale);
  assert.ok(ARCADE.easy.waveIntervalScale > ARCADE.medium.waveIntervalScale && ARCADE.medium.waveIntervalScale > ARCADE.hard.waveIntervalScale);

  const initialWaveTimes = {};
  for (const difficulty of ['easy', 'medium', 'hard']) {
    const tuning = ARCADE[difficulty];

    // Fixed rng = 0.5 for deterministic starting wave timer and walk speed
    const crowd = Crowd.createCrowd({ rng: () => 0.5, tuning });
    Crowd.populateSides(crowd);
    initialWaveTimes[difficulty] = crowd.timeToNextWave;

    assert.equal(crowd.figures.length, 2 * tuning.sizePerSide, `${difficulty} starting count`);
    assert.ok(
      crowd.figures.every((f) => Math.abs(f.speed - CROWD.CASUAL_WALK_SPEED * tuning.speedScale) < 1e-9),
      `${difficulty} walk speed`
    );

    // Trigger a wave with maximum random roll (0.999) to check waveSizeMax
    const waveCrowd = Crowd.createCrowd({ rng: () => 0.999, tuning });
    waveCrowd.timeToNextWave = 0;
    Crowd.update(waveCrowd, 1 / 60, 0, []);
    const spawnedInWave = waveCrowd.figures.length + waveCrowd.pending.length;
    assert.equal(spawnedInWave, tuning.waveSizeMax, `${difficulty} max wave size`);

    // Waves stop adding figures once maxFigures is reached
    const capped = Crowd.createCrowd({ rng: () => 0.5, tuning });
    for (let i = 0; i < tuning.maxFigures; i++) {
      Crowd.spawn(capped, { x: -0.7 + (i * 0.1), state: Crowd.STATES.IDLE });
    }
    capped.timeToNextWave = 0;
    Crowd.update(capped, 1 / 60, 0, []);
    assert.equal(capped.figures.length + capped.pending.length, tuning.maxFigures, `${difficulty} maxFigures cap`);

    // Residents do not leave when staying count is at or below minFigures
    const savedWeights = Object.assign({}, CROWD.ROUTINE_WEIGHTS);
    try {
      for (const k of Object.keys(CROWD.ROUTINE_WEIGHTS)) {
        CROWD.ROUTINE_WEIGHTS[k] = k === 'leave' ? 1 : 0;
      }
      const floorCrowd = Crowd.createCrowd({ rng: () => 0.5, waves: false, tuning });
      for (let i = 0; i < tuning.minFigures; i++) {
        const f = Crowd.spawn(floorCrowd, { x: -0.75 + i * 0.14, state: Crowd.STATES.IDLE });
        f.routineTime = 0;
      }
      Crowd.update(floorCrowd, 1 / 60, 0, []);
      assert.equal(
        floorCrowd.stats.leaves,
        0,
        `${difficulty} does not leave at minFigures (${tuning.minFigures})`
      );

      // A fresh crowd with minFigures + 1 idle residents permits leaving
      const aboveCrowd = Crowd.createCrowd({ rng: () => 0.5, waves: false, tuning });
      for (let i = 0; i < tuning.minFigures + 1; i++) {
        const f = Crowd.spawn(aboveCrowd, { x: -0.75 + i * 0.14, state: Crowd.STATES.IDLE });
        f.routineTime = 0;
      }
      Crowd.update(aboveCrowd, 1 / 60, 0, []);
      assert.ok(
        aboveCrowd.stats.leaves >= 1 &&
          aboveCrowd.figures.some((f) => f.plan && f.plan.kind === 'exit'),
        `${difficulty} allows leaving above minFigures (${tuning.minFigures})`
      );
    } finally {
      Object.assign(CROWD.ROUTINE_WEIGHTS, savedWeights);
    }
  }

  assert.ok(initialWaveTimes.easy > initialWaveTimes.medium && initialWaveTimes.medium > initialWaveTimes.hard);
});

test('Zen Mode starts from theme select, stays calmer, and never fails under sustained imbalance', () => {
  const copy = parseMenuCopy();
  const ui = bootUI();
  const { Config, Physics } = ui.Mediocrity;
  const button = (id) => ui.screenRoot.children.find((b) => b.getAttribute('data-screen-button') === id);

  ui.clearDrawnText();
  button('zen').click();
  assert.equal(ui.screens.getCurrent(), 'zen');
  assert.deepEqual(
    ui.screenRoot.children.map((b) => b.getAttribute('data-screen-button')),
    ['theme-everyday_desk', 'back']
  );
  const zenTexts = ui.drawnText.map((entry) => entry.text);
  assert.ok(zenTexts.includes(copy.title_zen), 'Zen screen renders Zen Mode title');
  assert.ok(zenTexts.includes(copy.desc_zen), 'Zen screen renders Zen description');
  assert.ok(zenTexts.includes('Everyday Desk'), 'Zen screen renders Everyday Desk theme');
  assert.ok(zenTexts.includes(copy.back), 'Zen screen renders Back');

  button('theme-everyday_desk').click();
  assert.equal(ui.screens.getCurrent(), 'game');
  assert.equal(ui.state.mode, 'zen');
  assert.deepEqual(plain(ui.state.modeOptions), { theme: 'everyday_desk' });
  assert.equal(ui.state.physics.noFail, true);
  assert.deepEqual(plain(ui.state.crowd.tuning), {
    waveIntervalScale: Config.ZEN.WAVE_INTERVAL_SCALE,
    waveSizeMax: Config.ZEN.WAVE_SIZE_MAX,
    maxFigures: Config.ZEN.MAX_FIGURES,
    speedScale: Config.ZEN.SPEED_SCALE
  });

  const cap = ui.state.physics.params.TIPPING_POINT_RAD * Config.ZEN.MAX_TILT_FRACTION;
  for (const sign of [1, -1]) {
    ui.app.restart();
    for (let i = 0; i < 4; i++) {
      Physics.placeObject(ui.state.physics, 'heavy', sign * 0.92);
    }
    for (let step = 0; step < 360; step++) {
      ui.app.stepOnce();
      assert.equal(ui.state.physics.mode, 'active', 'Zen must remain active');
      assert.equal(ui.state.physics.softResetCount, 0, 'Zen must never soft-reset');
      assert.ok(Math.abs(ui.state.physics.theta) <= cap + 1e-9, 'Zen angle stays capped');
    }
  }

  // Returning to Arcade restores normal failing behavior
  button('back').click();
  button('back').click();
  button('arcade').click();
  button('medium').click();
  assert.equal(ui.state.mode, 'arcade');
  assert.equal(ui.state.physics.noFail, false);
  for (let i = 0; i < 4; i++) {
    Physics.placeObject(ui.state.physics, 'heavy', 0.92);
  }
  for (let step = 0; step < 180 && ui.state.physics.softResetCount === 0; step++) {
    ui.app.stepOnce();
  }
  assert.ok(ui.state.physics.softResetCount >= 1, 'Arcade triggers soft reset under heavy imbalance');
});

test('wallpaper flag disables object dropping in Zen mode while default Zen still drops objects', () => {
  // Default Zen mode (no wallpaper flag) still drops objects on mouse and touch
  const defaultUi = bootUI();
  assert.equal(defaultUi.Mediocrity.Config.ZEN.NO_DROPS, false);
  defaultUi.app.startMode('zen');
  defaultUi.app.stepOnce();
  assert.equal(defaultUi.Mediocrity.Input.getState().canDropNow, true);

  defaultUi.gameCanvas.dispatch('pointerdown', {
    pointerType: 'mouse',
    button: 0,
    clientX: 640,
    clientY: 300
  });
  assert.equal(defaultUi.state.physics.objects.length, 1, 'default Zen drops an object on click');

  for (let i = 0; i < 20; i++) {
    defaultUi.app.stepOnce();
  }
  defaultUi.gameCanvas.dispatch('pointerdown', {
    pointerType: 'touch',
    pointerId: 11,
    clientX: 700,
    clientY: 300
  });
  defaultUi.dispatchWindow('pointerup', {
    pointerType: 'touch',
    pointerId: 11,
    clientX: 700,
    clientY: 300
  });
  assert.equal(defaultUi.state.physics.objects.length, 2, 'default Zen drops an object on touch lift');

  // Unrelated or falsy query strings leave NO_DROPS off
  assert.equal(bootUI({ search: '?wallpaper=0' }).Mediocrity.Config.ZEN.NO_DROPS, false);

  // Wallpaper query flags turn object dropping off in Zen mode
  for (const search of ['?wallpaper=1', '?wallpaper=true']) {
    const wp = bootUI({ search });
    assert.equal(wp.Mediocrity.Config.ZEN.NO_DROPS, true, `${search} sets Config.ZEN.NO_DROPS`);
    wp.app.startMode('zen');
    wp.app.stepOnce();
    assert.equal(wp.Mediocrity.Input.getState().canDropNow, false, `${search} reports canDropNow=false`);

    wp.gameCanvas.dispatch('pointerdown', {
      pointerType: 'mouse',
      button: 0,
      clientX: 640,
      clientY: 300
    });
    assert.equal(wp.state.physics.objects.length, 0, `${search} blocks mouse drop in Zen`);

    wp.gameCanvas.dispatch('pointerdown', {
      pointerType: 'touch',
      pointerId: 12,
      clientX: 700,
      clientY: 300
    });
    wp.dispatchWindow('pointerup', {
      pointerType: 'touch',
      pointerId: 12,
      clientX: 700,
      clientY: 300
    });
    assert.equal(wp.state.physics.objects.length, 0, `${search} blocks touch drop in Zen`);

    assert.equal(wp.Mediocrity.Input.triggerDrop(0, 'test'), null, `${search} blocks triggerDrop in Zen`);
    assert.equal(wp.state.physics.objects.length, 0);

    // Arcade mode is unaffected by the Zen wallpaper flag
    wp.app.startMode('arcade');
    wp.app.stepOnce();
    assert.equal(wp.Mediocrity.Input.getState().canDropNow, true);
    wp.gameCanvas.dispatch('pointerdown', {
      pointerType: 'mouse',
      button: 0,
      clientX: 640,
      clientY: 300
    });
    assert.equal(wp.state.physics.objects.length, 1, `${search} still allows drops in Arcade`);
  }
});

test('Settings screen persists volumes and track exclusions across reload and skips excluded tracks on play', () => {
  const copy = parseMenuCopy();
  const storage = createMemoryStorage();
  const ui = bootUI({ withAudio: true, storage });
  const button = (id) => ui.screenRoot.children.find((b) => b.getAttribute('data-screen-button') === id);

  ui.clearDrawnText();
  button('settings').click();
  assert.equal(ui.screens.getCurrent(), 'settings');

  const songs = ui.Mediocrity.Songs.list;
  const songIds = songs.map((s) => s.id);
  assert.deepEqual(
    ui.screenRoot.children.map((b) => b.getAttribute('data-screen-button')),
    ['music-volume', 'sfx-volume', 'background-tracks', 'back']
  );

  // Initial rendered copy matches notes/menu_copy.md
  let texts = ui.drawnText.map((entry) => entry.text);
  assert.ok(texts.includes(`${copy.music_volume}: 100%`));
  assert.ok(texts.includes(`${copy.sfx_volume}: 100%`));
  assert.ok(texts.includes(copy.background_tracks));
  assert.ok(texts.includes(`${songs.length}/${songs.length} ${copy.in_rotation}`));

  // Step music volume: 100% -> 0% -> 10%; SFX volume: 100% -> 0% -> 10% -> 20%
  button('music-volume').click();
  assert.equal(ui.Mediocrity.Settings.get().musicVolume, 0);
  button('music-volume').click();
  assert.equal(ui.Mediocrity.Settings.get().musicVolume, 0.1);

  button('sfx-volume').click();
  button('sfx-volume').click();
  button('sfx-volume').click();
  assert.equal(ui.Mediocrity.Settings.get().sfxVolume, 0.2);

  // Background Tracks opens a list: one row per song, title then artist and status
  ui.clearDrawnText();
  button('background-tracks').click();
  assert.equal(ui.screens.getCurrent(), 'tracks');
  assert.deepEqual(
    ui.screenRoot.children.map((b) => b.getAttribute('data-screen-button')),
    [...songIds.map((id) => 'track-' + id), 'back']
  );
  texts = ui.drawnText.map((entry) => entry.text);
  assert.ok(texts.includes(copy.background_tracks), 'Background Tracks heading');
  for (const song of songs) {
    assert.ok(texts.includes(song.title), `row for ${song.title}`);
  }
  const porch = songs.find((s) => s.id === 'porch-light-glow');
  assert.ok(texts.includes(`${porch.artist} · ${copy.in_rotation} · ${copy.now_playing}`));

  // Exclude the currently playing track (porch-light-glow)
  assert.equal(ui.Mediocrity.Music.currentSong(), 'porch-light-glow');
  ui.clearDrawnText();
  button('track-porch-light-glow').click();
  assert.equal(ui.Mediocrity.Settings.isTrackEnabled('porch-light-glow'), false);
  texts = ui.drawnText.map((entry) => entry.text);
  assert.ok(texts.includes(`${porch.artist} · ${copy.track_off} · ${copy.now_playing}`),
    'excluded track shows Off');

  // Cannot exclude the last remaining enabled track from Settings
  button('track-midnight-hangang').click();
  button('track-seoul-loop').click();
  button('track-dusty-crate-loop').click();
  assert.equal(ui.Mediocrity.Settings.isTrackEnabled('dusty-crate-loop'), true);

  // Back returns to Settings, which counts the songs in rotation
  ui.clearDrawnText();
  button('back').click();
  assert.equal(ui.screens.getCurrent(), 'settings');
  texts = ui.drawnText.map((entry) => entry.text);
  assert.ok(texts.includes(`1/${songs.length} ${copy.in_rotation}`));

  // Starting a game switches away from the excluded track immediately
  button('back').click();
  button('zen').click();
  button('theme-everyday_desk').click();
  assert.equal(ui.Mediocrity.Music.currentSong(), 'dusty-crate-loop');

  // Reloading in a new UI instance with the same localStorage restores everything
  const reloaded = bootUI({ withAudio: true, storage });
  assert.deepEqual(plain(reloaded.Mediocrity.Settings.get()), {
    musicVolume: 0.1,
    sfxVolume: 0.2,
    excluded: ['porch-light-glow', 'midnight-hangang', 'seoul-loop']
  });
  assert.equal(reloaded.Mediocrity.Music.currentSong(), 'dusty-crate-loop');

  const rButton = (id) => reloaded.screenRoot.children.find((b) => b.getAttribute('data-screen-button') === id);
  reloaded.clearDrawnText();
  rButton('settings').click();
  const rTexts = reloaded.drawnText.map((entry) => entry.text);
  assert.ok(rTexts.includes(`${copy.music_volume}: 10%`), 'reloaded Music Volume label');
  assert.ok(rTexts.includes(`${copy.sfx_volume}: 20%`), 'reloaded SFX Volume label');
  reloaded.clearDrawnText();
  rButton('background-tracks').click();
  const r2 = reloaded.drawnText.map((entry) => entry.text);
  assert.ok(r2.includes(`${porch.artist} · ${copy.track_off}`), 'reloaded excluded track label');
  const dusty = songs.find((s) => s.id === 'dusty-crate-loop');
  assert.ok(r2.includes(`${dusty.artist} · ${copy.in_rotation} · ${copy.now_playing}`),
    'reloaded enabled track label');
});

test('jukebox bar shows the song and drives play/pause, next and previous', () => {
  const ui = bootUI({ withAudio: true, storage: createMemoryStorage() });
  const { Music, Jukebox, Songs } = ui.Mediocrity;
  const box = Jukebox.instance;
  assert.ok(box, 'jukebox bar mounted');
  assert.ok(ui.appEl.children.includes(box.el), 'bar lives in #app');
  assert.equal(box.el.getAttribute('data-interactive'), 'true', 'taps on the bar never drop items');

  const first = Songs.list[0];
  assert.equal(box.getText(), `1. ${first.artist} - ${first.title}`);
  assert.equal(box.getTime(), '00:00');
  assert.equal(Jukebox.formatTime(83.4), '01:23');

  // Unlock playback with a gesture, then pause / resume
  ui.dispatchWindow('keydown', { key: 'Shift' });
  const playingEls = () => ui.audioElements.filter((el) => !el.paused).length;
  assert.ok(playingEls() > 0);
  box.buttons.play.click();
  assert.equal(Music.isPaused(), true);
  assert.equal(playingEls(), 0);
  assert.equal(box.buttons.play.getAttribute('aria-label'), 'Play');
  box.buttons.play.click();
  assert.equal(Music.isPaused(), false);
  assert.ok(playingEls() > 0);

  // Next / previous wrap through the rotation and resume a paused player
  box.buttons.play.click();
  box.buttons.next.click();
  assert.equal(Music.currentSong(), Songs.list[1].id);
  assert.equal(Music.isPaused(), false);
  assert.equal(box.getText(), `2. ${Songs.list[1].artist} - ${Songs.list[1].title}`);
  box.buttons.prev.click();
  assert.equal(Music.currentSong(), first.id);
  box.buttons.prev.click();
  assert.equal(Music.currentSong(), Songs.list[Songs.list.length - 1].id);
});
