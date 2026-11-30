# Task: Sound mapping tests

Write tests for the item-to-material mapping and the per-material sound parameter lookup in js/sound.js, separate from the AudioContext. Cover every droppable item in data.js, unknown items falling back to a default, and the mute flag. Use the project's existing test setup. Do not change the game logic.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 182: Plan 181, step 1: Impact sound notes per material (ollama, qwen2.5-coder:14b-16k; done)
Asked: Write one line per material, in this order: wood, metal, glass, ceramic, stone, cloth, paper, plastic, rubber, fruit, soft (a bag of stuff). Each line has the form 'material: sound character | pitch (low, mid or high) | decay in ms | how it sounds when it hits a piece of wood'. Use 12 words or fewer for the last field. Output only the 11 lines, no headings and no other text.
Files changed: `notes/impact_sounds.md`
Agent's report:
```
wood: *thud* | low | 1000ms | Warm, dull impact.
metal: *clank* | high | 200ms | Clear, resonant sound.
glass: *clink* | high | 300ms | Sharp, brittle sound.
ceramic: *ding* | mid | 400ms | Smooth, crisp impact.
stone: *boom* | low | 500ms | Heavy, deep sound.
cloth: *rustle* | low | 150ms | Soft, swishing sound.
paper: *crinkle* | mid | 300ms | Thin, crisp impact.
plastic: *snap* | high | 250ms | Sharp, brittle sound.
rubber: *bounce* | mid | 600ms | Bouncy, squishy sound.
fruit: *squish* | mid | 400ms | Juicy, soft impact.
soft (bag of stuff): *mush* | low | 700ms | Spongy, compressible sound.
```

### Run 183: Plan 181, step 2: Item impact sounds on drop (claude_code, sonnet; done)
Asked: Read notes/impact_sounds.md and js/data.js, js/physics.js, js/main.js. Map every droppable item in data.js to one material from the notes. Add js/sound.js: a WebAudio synth (no audio files, no new dependencies) that plays a short impact on a wooden plank for each material, using the pitch, decay and character from the notes (noise burst plus a damped sine for wood, ringing for glass and metal, dull thud for cloth). Trigger it when an item lands on the plank, from the existing landing event. Start the AudioContext only after a user gesture. Add a mute flag in js/config.js. Keep the diff minimal.
Files changed: `STATE.md`, `index.html`, `js/config.js`, `js/data.js`, `js/main.js`, `js/sound.js`, `tests/sound.test.js`
Agent's report:
```
Items now play a synthesized impact sound when they land on the plank. I couldn't run the tests because `node` needed approval, so neither the tests nor the sound has been verified.

**Material mapping** (`js/data.js`):

| Item | Material | Why |
|---|---|---|
| Paperclip & Sticky Note | metal | My call: the paperclip is what would click on the wood |
| Ceramic Coffee Mug | ceramic | |
| Thick Hardcover Manual | paper | `cloth` would also fit a cloth-bound cover, for a duller thud |

**Changes**
- **`js/sound.js` (new):** a WebAudio synth with a voice for all 11 materials, using the decay times from the notes. I chose the frequencies to match each low, mid or high pitch and the described character. Wood is damped sines plus a noise burst, metal, glass and ceramic ring, and cloth is a muffled thud. Every material except wood also gets a short plank knock.
- **User gesture:** the AudioContext is created only on the first click, tap or key press.
- **`js/main.js`:** one sound per existing `land` event. The starting mute state now comes from the config.
- **`js/config.js`:** added `AUDIO.MUTED`, set to `false`.
- **Mute button:** `sound.js` is exposed as `Mediocrity.Audio`, which the HUD already calls, so the existing button should now mute the sound.
- **Also changed:** `index.html` loads the new script, `tests/sound.test.js` is new, and `STATE.md` is updated.

**Left open**
- **Tests:** run `node --test tests/sound.test.js tests/main.test.js tests/physics.test.js tests/crowd.test.js`.
- **Listening check:** open `index.html`, drop each of the three items and try the mute button. Expect to tune the levels and frequencies by ear.
- **Notes look odd in places:** wood lasts 1000 ms while ringing metal lasts only 200 ms. I followed them as written; to change a decay, edit both the notes and `sound.js`, since the test compares them.
- **Silent case:** an item still falling when a soft reset starts has no `land` event, so it makes no sound.
- **Review:** no independent review was run.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. From Milestone 2, commute waves, crowd physics, silhouette drawing and tests are done in code; overachiever, object interaction, cleanup crew and random gestures are left. Neither the HUD nor the tests have been run yet (execution was not permitted).

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

### Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends, `leaving` despawns past the margin. `update()` also runs commute waves (4-7 `leaving` figures every 12-18 s, from the centre toward one end, staggered 0.2-0.5 s). Tests (`node tests/crowd.test.js`, never run) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Crowd weight in physics: `Physics.step(world, dt, crowd)` and `computeTorque(world, crowd)` take an optional `Mediocrity.Crowd` crowd (total mass at its centre of mass); `computeTorque` also returns `totalMass` and `centerOfGravity`. The caller runs `Crowd.update`.
- Crowd in the game loop (`js/main.js`): created on start, updated each fixed step (held while paused or soft-resetting), passed to `Physics.step`. `world.crowd` shares `crowd.figures`, so figures draw, slide off on soft reset and weigh once. Fresh crowd after a soft reset or `app.restart()` (no UI calls it). Tests: `node tests/main.test.js`.
- Crowd drawing (`drawCrowd` in `js/renderer.js`): small ink figures (head, body, arms, legs), height `beamLength * 0.04` (min 18 px). `walking`/`leaving` swing legs and arms by distance walked and fade out past a beam end; `standing`/`sliding` hold a still pose. Not yet seen in a browser.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests: `node tests/sound.test.js` (never run); not yet heard in a browser.

- `tests/physics.test.js` (`node tests/physics.test.
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` walks past it and is removed beyond `DESPAWN_MARGIN`, `standing` holds still. `Crowd.update` and the crowd mass readouts i…

## Files named in the task
### `js/sound.js`
```
(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config || {};

  // Impact of each material on the wooden plank (character from notes/impact_sounds.md).
  // decay: seconds. tones: damped sines as [Hz, level]; bend: end pitch / start pitch.
  // noise: filtered burst; time: seconds, attack: fade-in for soft materials.
  var MATERIALS = {
    // Warm, dull thud: woody damped sines with a short knock of noise
    wood: { decay: 1.0, tones: [[165, 0.8], [410, 0.25]],
      noise: { filter: 'lowpass', freq: 900, level: 0.5, time: 0.05 } },
    // Clear ringing clank: inharmonic partials
    metal: { decay: 0.2, tones: [[1850, 0.35], [2790, 0.25], [4210, 0.15]],
      noise: { filter: 'highpass', freq: 3000, level: 0.3, time: 0.02 } },
    // Sharp, brittle ringing clink
    glass: { decay: 0.3, tones: [[2300, 0.35], [3720, 0.22], [5480, 0.12]],
      noise: { filter: 'highpass', freq: 5000, level: 0.25, time: 0.015 } },
    // Smooth, crisp ding
    ceramic: { decay: 0.4, tones: [[820, 0.45], [1930, 0.2]],
      noise: { filter: 'bandpass', freq: 2400, level: 0.3, time: 0.025 } },
    // Heavy, deep boom
    stone: { decay: 0.5, tones: [[85, 0.9], [140, 0.4]],
      noise: { filter: 'lowpass', freq: 500, level: 0.7, time: 0.08 } },
    // Soft, swishing dull thud: mostly muffled noise, no ringing
    cloth: { decay: 0.15, tones: [[110, 0.25]],
      noise: { filter: 'lowpass', freq: 450, level: 0.6, time: 0.15, attack: 0.012 } },
    // Thin, crisp crinkle
    paper: { decay: 0.3, tones: [[430, 0.15]],
      noise: { filter: 'bandpass', freq: 2800, level: 0.55, time: 0.3 } },
    // Sharp, brittle snap
    plastic: { decay: 0.25, tones: [[1500, 0.3], [2450, 0.15]],
      noise: { filter: 'bandpass', freq: 3500, level: 0.45, time: 0.03 } },
    // Bouncy: the pitch drops as it gives
    rubber: { decay: 0.6, tones: [[520, 0.5]], bend: 0.45,
      noise: { filter: 'lowpass', freq: 800, level: 0.25, time: 0.04 } },
    // Juicy, soft squish
    fruit: { decay: 0.4, tones: [[380, 0.3]], bend: 0.55,
      noise: { filter: 'bandpass', freq: 700, level: 0.55, time: 0.18, attack: 0.01 } },
    // Bag of stuff: spongy low mush
    soft: { decay: 0.7, tones: [[95, 0.4]], bend: 0.7,
      noise: { filter: 'lowpass', freq: 320, level: 0.6, time: 0.35, attack: 0.02 } }
  };

  // Shared knock of the plank itself, under every material except wood
  var PLANK = { freq: 165, level: 0.25, time: 0.12 };

  var MASTER_LEVEL = 0.4; // keeps the loudest voice (stone) below clipping
  var SILENCE = 0.0001;
  var GESTURES = ['pointerdown', 'pointerup', 'mousedown', 'touchend', 'keydown'];

  var muted = Boolean(Config.AUDIO && Config.AUDIO.MUTED);
  var context = null;
  var master = null;
  var noiseBuffer = null;

  // Browsers only allow audio to start from a user gesture
  function unlock() {
    var AudioContextClass = root.AudioContext || root.webkitAudioContext;
    if (!AudioContextClass) {
      return;
    }
    try {
      if (!context) {
        context = new AudioContextClass();
        master = context.createGain();
        master.gain.value = muted ? 0 : MASTER_LEVEL;
        master.connect(context.destination);

        noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
        var samples = noiseBuffer.getChannelData(0);
        for (var i = 0; i < samples.length; i++) {
          samples[i] = Math.random() * 2 - 1;
        }
      }
      if (context.state === 'suspended') {
        context.resume();
      }
    } catch (err) {
      // The game stays playable without sound
    }
  }

  // Connects source -> (optional filter) -> envelope -> master and plays it once
  function play(source, filter, level, start, duration, attack) {
    var envelope = context.createGain();
    envelope.gain.setValueAtTime(SILENCE, start);
    envelope.gain.linearRampToValueAtTime(level, start + (attack || 0.002));
    envelope.gain.exponentialRampToValueAtTime(SILENCE, start + duration);

    if (filter) {
      source.connect(filter);
      filter.connect(envelope);
    } else {
      source.connect(envelope);
    }
    envelope.connect(master);
    source.start(start);
    source.stop(start + duration);
  }

  function playTone(freq, level, start, duration, bend) {
    var osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (bend) {
      osc.frequency.exponentialRampToValueAtTime(freq * bend, start + duration);
    }
    play(osc, null, level, start, duration);
  }

  // Returns true if a sound was started
  function playImpact(material) {
    var spec = MATERIALS[material];
    if (!spec || muted || !context || context.state !== 'running') {
      return false;
    }
    var now = context.currentTime;

    spec.tones.forEach(function (tone) {
      playTone(tone[0], tone[1], now, spec.decay, spec.bend);
    });
    if (material !== 'wood') {
      playTone(PLANK.freq, PLANK.level, now, PLANK.time);
    }

    var source = context.createBufferSource();
    source.buffer = noiseBuffer;
    var filter = context.createBiquadFilter();
    filter.type = spec.noise.filter;
    filter.frequency.value = spec.noise.freq;
    play(source, filter, spec.noise.level, now, spec.noise.time, spec.noise.attack);

    return true;
  }

  // Called by the HUD mute button; also silences sounds still ringing
  function setMuted(next) {
    muted = Boolean(next);
    if (master) {
      master.gain.value = muted ? 0 : MASTER_LEVEL;
    }
  }

  if (typeof root.addEventListener === 'function') {
    GESTURES.forEach(function (type) {
      root.addEventListener(type, unlock, true);
    });
  }

  Mediocrity.Audio = {
    MATERIALS: MATERIALS,
    playImpact: playImpact,
    setMuted: setMuted
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
