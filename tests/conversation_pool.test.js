'use strict';

// Run from the project folder:  node tests/conversation_pool.test.js
// Tests the new mini-conversation pool (notes/mini_conversations_*.md wired into js/crowd.js).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const NOTE_FILES = [
  'notes/mini_conversations_mundane.md',
  'notes/mini_conversations_whimsical.md'
];

const LINE_SEC = 3.5;
const COOLDOWN_SEC = 10;
const STEP = 0.125;

function normalizeText(text) {
  return text.replace(/[\u2018\u2019]/g, "'");
}

function parseMiniConversations(relativePath) {
  const raw = fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
  const conversations = [];
  let current = null;

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const heading = /^##\s+(.+)$/.exec(line);
    if (heading) {
      current = { id: heading[1].trim(), source: relativePath, lines: [] };
      conversations.push(current);
      continue;
    }

    assert.ok(current, `${relativePath}: line before any conversation id: ${line}`);
    const spoken = /^([AB]):\s+(.+)$/.exec(line);
    assert.ok(spoken, `${relativePath} (${current.id}): invalid line format: ${line}`);
    current.lines.push({ speaker: spoken[1], text: spoken[2].trim() });
  }

  return conversations;
}

function loadBaselineLines() {
  return fs.readFileSync(path.join(ROOT, 'notes/stick_dialogue.md'), 'utf8')
    .split(/\r?\n/)
    .filter((row) => row.includes('|'))
    .map((row) => row.split('|')[1].trim());
}

function loadCrowd(customSpeechLines) {
  const context = vm.createContext({});
  for (const file of ['js/config.js', 'js/data.js', 'js/physics.js', 'js/crowd.js']) {
    const filename = path.join(ROOT, file);
    let source = fs.readFileSync(filename, 'utf8');
    if (file === 'js/crowd.js' && customSpeechLines) {
      const replacement = 'var SPEECH_LINES = ' + JSON.stringify(customSpeechLines) + ';';
      const patched = source.replace(/var SPEECH_LINES = \[[\s\S]*?\];/, replacement);
      assert.notEqual(patched, source, 'expected SPEECH_LINES declaration in js/crowd.js');
      source = patched;
    }
    vm.runInContext(source, context, { filename });
  }
  return context.Mediocrity.Crowd;
}

// Drives two standing figures through `exchangeCount` complete A/B exchanges
function collectExchanges(Crowd, exchangeCount) {
  const crowd = Crowd.createCrowd({ rng: () => 0.5, waves: false });
  const a = Crowd.spawn(crowd, { x: 0.2, direction: 1, state: Crowd.STATES.STANDING });
  const b = Crowd.spawn(crowd, { x: 0.3, direction: -1, state: Crowd.STATES.STANDING });
  const exchanges = [];
  let current = null;
  let lastSpeech = null;
  const maxTime = (exchangeCount + 2) * (2 * LINE_SEC + COOLDOWN_SEC + 1);

  while (exchanges.length < exchangeCount && crowd.speechTime < maxTime) {
    Crowd.update(crowd, STEP, 0);
    if (crowd.speech && crowd.speech !== lastSpeech) {
      if (!current) {
        current = {
          lines: [{ speaker: crowd.speech.speaker === a ? 'A' : 'B', text: crowd.speech.text }]
        };
      } else {
        current.lines.push({
          speaker: crowd.speech.speaker === a ? 'A' : 'B',
          text: crowd.speech.text
        });
        exchanges.push(current);
        current = null;
      }
    }
    lastSpeech = crowd.speech;
  }

  assert.equal(exchanges.length, exchangeCount, 'expected all requested exchanges to play');
  return exchanges;
}

const NEW_CONVERSATIONS = NOTE_FILES.flatMap(parseMiniConversations);
const BASELINE_LINES = loadBaselineLines();

test('every new conversation has a unique id', () => {
  const seen = new Set();
  for (const conv of NEW_CONVERSATIONS) {
    assert.ok(conv.id.length > 0, `empty id in ${conv.source}`);
    assert.ok(!seen.has(conv.id), `duplicate conversation id: ${conv.id}`);
    seen.add(conv.id);
  }
  assert.equal(seen.size, NEW_CONVERSATIONS.length);
});

test('each new conversation has 2 to 4 lines that alternate A and B', () => {
  assert.ok(NEW_CONVERSATIONS.length > 0);
  for (const conv of NEW_CONVERSATIONS) {
    assert.ok(
      conv.lines.length >= 2 && conv.lines.length <= 4,
      `${conv.id}: expected 2 to 4 lines, got ${conv.lines.length}`
    );
    conv.lines.forEach((line, index) => {
      const expectedSpeaker = index % 2 === 0 ? 'A' : 'B';
      assert.equal(
        line.speaker,
        expectedSpeaker,
        `${conv.id} line ${index + 1}: expected ${expectedSpeaker}, got ${line.speaker}`
      );
      assert.ok(line.text.length > 0, `${conv.id} line ${index + 1}: empty line text`);
    });
  }
});

test('the count of new conversations is at least 50 in both notes and game pool', () => {
  assert.ok(
    NEW_CONVERSATIONS.length >= 50,
    `expected at least 50 new conversations in notes, got ${NEW_CONVERSATIONS.length}`
  );

  const Crowd = loadCrowd();
  const baselineCount = BASELINE_LINES.length / 2;
  const expectedTotal = baselineCount + NEW_CONVERSATIONS.length;
  const exchanges = collectExchanges(Crowd, expectedTotal + 1);

  // Pool wraps back to the very first baseline exchange only after all baseline + new pairs
  assert.deepEqual(
    exchanges[expectedTotal].lines.map((l) => l.text),
    [BASELINE_LINES[0], BASELINE_LINES[1]]
  );

  const newExchanges = exchanges.slice(baselineCount, expectedTotal);
  assert.ok(
    newExchanges.length >= 50,
    `expected at least 50 new conversations in game pool, got ${newExchanges.length}`
  );

  // Every new conversation in the game pool plays alternating A/B and matches the notes
  const seenPairs = new Set();
  newExchanges.forEach((exchange, idx) => {
    const source = NEW_CONVERSATIONS[idx];
    assert.deepEqual(exchange.lines.map((l) => l.speaker), ['A', 'B']);
    assert.deepEqual(
      exchange.lines.map((l) => l.text),
      [normalizeText(source.lines[0].text), normalizeText(source.lines[1].text)],
      `mismatch for ${source.id}`
    );
    const key = exchange.lines.map((l) => l.text).join('\n');
    assert.ok(!seenPairs.has(key), `duplicate wired pair for ${source.id}`);
    seenPairs.add(key);
  });
});

test('the picker never returns the same conversation twice in a row', () => {
  const Crowd = loadCrowd();
  const totalPoolSize = BASELINE_LINES.length / 2 + NEW_CONVERSATIONS.length;
  // Walk more than two full wraps through the pool
  const exchanges = collectExchanges(Crowd, totalPoolSize * 2 + 5);

  for (let i = 1; i < exchanges.length; i++) {
    const prev = exchanges[i - 1].lines.map((l) => l.text).join('\n');
    const curr = exchanges[i].lines.map((l) => l.text).join('\n');
    assert.notEqual(curr, prev, `repeated conversation back-to-back at exchange ${i}: ${curr}`);
  }
});

test('the picker still works when the pool is small', () => {
  // Small pools of 2 and 3 conversations cycle cleanly with no back-to-back repeats
  for (const poolSize of [2, 3]) {
    const smallLines = [];
    for (let i = 1; i <= poolSize; i++) {
      smallLines.push(`Line ${i}A`, `Line ${i}B`);
    }
    const Crowd = loadCrowd(smallLines);
    const exchanges = collectExchanges(Crowd, poolSize * 3);

    for (let i = 0; i < exchanges.length; i++) {
      const slot = i % poolSize;
      assert.deepEqual(exchanges[i].lines, [
        { speaker: 'A', text: `Line ${slot + 1}A` },
        { speaker: 'B', text: `Line ${slot + 1}B` }
      ]);
      if (i > 0) {
        const prev = exchanges[i - 1].lines.map((l) => l.text).join('\n');
        const curr = exchanges[i].lines.map((l) => l.text).join('\n');
        assert.notEqual(curr, prev, `small pool (${poolSize}) repeated back-to-back at ${i}`);
      }
    }
  }

  // Edge case: pool of a single conversation still plays cleanly without errors
  const SingleCrowd = loadCrowd(['Only A', 'Only B']);
  const singleExchanges = collectExchanges(SingleCrowd, 3);
  for (const exchange of singleExchanges) {
    assert.deepEqual(exchange.lines, [
      { speaker: 'A', text: 'Only A' },
      { speaker: 'B', text: 'Only B' }
    ]);
  }
});
