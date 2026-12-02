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

function bootUI(options) {
  const opts = options || {};
  const width = opts.width || 1280;
  const height = opts.height || 720;
  const withPointerEvents = opts.pointerEvents !== false;
  const winListeners = {};
  const drawnText = [];
  const openedLinks = [];
  const frames = [];
  let nextRafId = 1;
  let canceledRafIds = [];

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

  const context = vm.createContext({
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
    document: doc
  });
  if (withPointerEvents) {
    context.PointerEvent = function PointerEvent() {};
  }
  context.window = context;

  const files = [
    'js/config.js',
    'js/data.js',
    'js/physics.js',
    'js/crowd.js',
    'js/renderer.js',
    'js/input.js',
    'js/hud.js',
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
