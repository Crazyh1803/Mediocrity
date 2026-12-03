'use strict';

// Run from the project folder:  node tests/depth.test.js
// Figures spread across the plank's depth, and jumpers dissolve into pixels.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

// An offscreen canvas that reads back as solid ink
const small = new Proxy({
  getImageData: (x, y, w, h) => ({ data: new Array(w * h * 4).fill(255) })
}, { get: (t, key) => (key in t ? t[key] : () => {}), set: () => true });
const context = vm.createContext({ document: { createElement: () => ({ getContext: () => small }) } });
for (const file of ['js/config.js', 'js/data.js', 'js/physics.js', 'js/crowd.js', 'js/renderer.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
}
const { Config, Crowd, Renderer } = context.Mediocrity;

const LAYOUT = { beamLength: 800, beamHalfLength: 400, fulcrumX: 500, fulcrumY: 400, beamThickness: 30,
  groundY: 520, scale: 1, width: 1000, height: 700 };

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

test('residents use the back and front of the plank', () => {
  const crowd = Crowd.populateSides(Crowd.createCrowd({ rng: seeded(7) }));
  const seen = [];
  for (let i = 0; i < 6000; i++) {
    Crowd.update(crowd, Config.LOOP.FIXED_DT, 0);
    for (const figure of crowd.figures) {
      const depth = figure.depth || 0;
      assert.ok(depth >= -1 && depth <= 1);
      if (figure.state === 'posing') seen.push(depth);
    }
  }
  assert.ok(Math.min(...seen) < -0.6, 'acts near the back');
  assert.ok(Math.max(...seen) > 0.6, 'acts near the front');
});

test('a jumper loses more pixels the further it falls', () => {
  const count = (elapsed) => {
    let pixels = 0;
    const figure = { id: 1, x: 1, y: 0, alpha: 1 - elapsed, state: 'jumping', direction: 1,
      jump: { arc: { fromX: 1, fromY: 0, toX: 1.2, toY: -0.32, duration: 1 }, elapsed } };
    const ctx = new Proxy({}, {
      get: (t, key) => (key === 'fillRect' ? () => pixels++ : () => {}),
      set: () => true
    });
    Renderer.drawCrowd(ctx, LAYOUT, { theta: 0, crowd: [figure] }, Config.PALETTE, 0);
    return pixels;
  };
  const whole = count(0.05);
  const half = count(0.5);
  const late = count(0.85);
  assert.ok(whole > half && half > late && late > 0, `${whole} ${half} ${late}`);
  assert.equal(count(0.99), 0);
});
