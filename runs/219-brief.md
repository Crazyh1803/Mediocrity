# Task: Settings screen and track rotation

Add a Settings screen with a music volume slider, an SFX volume slider, and a Tracks list where each song can be toggled in or out of rotation (labels from notes/menu_copy.md). Wire the volumes into js/music.js and js/sound.js, and skip excluded tracks when the music rotation picks the next song. Save the settings to localStorage and load them on start. Files: js/main.js, js/music.js, js/sound.js, js/songs.js, js/hud.js. Constraints: no new dependencies; a Back button returns to title. Done when a changed volume or excluded track survives a page reload.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 217: Plan 213, step 4: Zen Mode with theme select (claude_code, sonnet; done)
Asked: After Zen Mode is chosen, show a theme screen with the one existing theme (plus Back), then start the game in Zen mode. Zen is very hard to lose: no fail state, slower and fewer commuters, the stick-figure crowd just goes about its day, and minor tweaks are easy to adjust in js/config.js. Files: js/main.js, js/config.js, js/data.js, js/crowd.js, js/physics.js. Constraints: keep Arcade behavior unchanged. Done when Zen Mode starts from title, theme, game, and never ends in failure.
Files changed: `js/config.js`, `js/crowd.js`, `js/main.js`, `js/physics.js`, `tests/screens.test.js`
Agent's report:
```
I couldn't run the tests: every attempt to run `node --test` needs approval that this session can't give. I also haven't added the Zen test, because the bash heredoc that appends it was blocked too.

**Changes (all untested):**
- **`js/config.js`:** new `Config.ZEN` block with the theme list, `NO_FAIL`, `MAX_TILT_FRACTION`, `WAVE_INTERVAL_SCALE` (2.5), `WAVE_SIZE_MAX` (2), `MAX_FIGURES` (8) and `SPEED_SCALE` (0.6).
- **`js/physics.js`:** when `world.noFail` is set, the beam is clamped to 90% of the tipping angle and never triggers a soft reset. Arcade is unchanged, since the flag is only set for Zen.
- **`js/crowd.js`:** `createCrowd` takes an optional `tuning` object that slows walking and makes waves smaller and less frequent. Without it, behaviour is as before.
- **`js/main.js`:** the Zen screen now shows one button per theme (Everyday Desk) plus Back. Choosing it calls `startMode('zen')`, which sets `noFail`, rebuilds the crowd with the Zen tuning and starts the game. Starting any other mode clears `noFail`.
- **`tests/screens.test.js`:** the keyboard test needed ArrowDown before Enter, because the first button on the Zen screen is now the theme rather than Back. That edit is made.

`js/data.js` is untouched. The crowd already just goes about its day, and I didn't change its activities.

**Still to do:** run `node --test tests/`, add a Zen test (the theme screen lists the theme plus Back, the game starts, and `softResetCount` stays 0 when `omega` is pushed hard), and check it in a browser. I didn't update `STATE.md`.
```

### Run 218: Plan 213, step 5: Arcade mode difficulty select (codex; done)
Asked: After Arcade is chosen, show Easy, Medium and Hard options (plus Back) using the copy in notes/menu_copy.md. Each step up adds more commuters and increases the attention needed, using the existing fail rules. Put the commuter counts and pacing in js/config.js or js/data.js as one table. Files: js/main.js, js/config.js, js/data.js, js/crowd.js. Constraints: keep Zen behavior unchanged. Done when each difficulty starts with its configured commuter count.
Files changed: `.ai/plans/arcade-difficulty.md`, `STATE.md`, `js/config.js`, `js/crowd.js`, `js/main.js`, `tests/screens.test.js`
Agent's report:
```
Arcade now offers Easy, Medium, Hard, and Back using the supplied menu copy. Easy starts with **4** commuters, Medium with **6**, and Hard with **8**. Each step increases crowd size and pace. Arcade still uses the existing soft-reset rules, and Zen keeps its no-fail behavior.

Changed `js/main.js`, `js/config.js`, and `js/crowd.js`. The difficulty settings are in one table in `js/config.js`. Updated `tests/screens.test.js` and `STATE.md`.

**Verification:** All 152 tests passed, including starts from the Arcade menu at each difficulty. Claude approved the change through `ak-review`. Live browser checks remain open, and the sandbox blocked feature-branch creation.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection and Arcade difficulty selection. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. All 152 automated tests pass. Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, Credits (copy from `notes/menu_copy.md`), mouse/touch/keyboard (arrows + Enter) navigation, Back button on every non-title screen, and game loop running only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Zen starts with six residents and keeps its slower waves and walking. Residents walk past one another and fade out when walking or jumping off.
- Residents stroll, talk in groups, pose, flow through yoga, sit in a butterfly pose to meditate, dance, and spar in pairs. They lean on objects, swim in mugs, sit on books, and read notes. The director prioritizes an item use when one is overdue.
- Carried objects weigh at the carrier while on the plank. If walking off either end would exceed the balance limit, a resident can jump from a safe takeoff point. The carried item fades and is removed with the resident.
- Three seeded five-minute game-loop tests check crowd activity, item use and carries. Single-drop tests cover coffee use and light-item removal. Renderer tests cover activities, fading jumpers and starting spacing in portrait.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble (the drifting side pulses; no side name labels), status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests pass; not yet heard in a browser. No default material: an unknown one is silent.
- Music (`js/songs.js` dat
[...rest of STATE.md cut...]

## Recent decisions
- Music: stem songs that follow the beam (first song: Porch Light Glow): **Data:** songs live in `js/songs.js` (`Mediocrity.Songs.list`). Each has an `id`, a `title` and `stems`; each stem has a `src` in `assets/audio/` and a mix curve per…
- Crowd rules (run 206): commuters become residents: Replaces the crossing, occupancy, turn-taking, hangout and refill rules of plans 181/196 and runs 194/204.
- Milestone 2: crowd, first part (commute waves): **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- Plan 181: jumping: **Landing:** a ballistic arc (`Physics.createJumpArc`) to `PHYSICS.GROUND_Y`; the figure is then an `idle` resident on that side.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).
- Plan 196: poses, idle movement and drift labels: **Poses:** residents hold a pose from `Config.CROWD.POSES` (`arms-up`, `leaning`, `hands-on-hips`, `sitting`, `arms-folded`) for `POSE_DURATION_*` s; a centre visitor may hold `figure.pose…
- Plan 196: plank object interaction: **Decoupled input:** `js/main.js` passes resting items to `Crowd.update(crowd, dt, theta, objects)` as plain `{ id, x, radius, mass }` in beam units (falling and carried items excluded), so `crowd.js`…

## Files named in the task
- `js/hud.js` (code, 42335 bytes, tags: js)

- `js/main.js` (code, 39677 bytes, tags: js)

- `js/music.js` (code, 6579 bytes, tags: js)

### `js/songs.js`
```
(function (root) {
  'use strict';

  // Music library. Each song is a set of stems that play in sync; each stem's
  // volume follows the beam tilt through a mix curve per side.
  //
  // Curves are [degrees from level, gain 0..1] points, sorted by degrees and
  // read with linear interpolation (clamped at both ends).
  //   slackers:      beam tilted left  (theta < 0)
  //   overachievers: beam tilted right (theta > 0)
  // At level every stem should be at full gain. A step (two points at the same
  // degree) cuts a stem the moment that angle is crossed; Music then drops it
  // fast (MUSIC_CUT_SECONDS) instead of easing it out.
  //
  // To add a song: drop its stems in assets/audio/ and add an entry below.
  // Files load through <audio src>, so this works from file:// too.
  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var PHYSICS = (Mediocrity.Config && Mediocrity.Config.PHYSICS) || {};

  var DIR = 'assets/audio/';
  var EDGE = typeof PHYSICS.GOLDEN_MEAN_DEG === 'number' ? PHYSICS.GOLDEN_MEAN_DEG : 4.5;

  var FULL = [[0, 1]];
  // Thins slightly as the beam nears the Golden Mean edge, then drops out
  // completely once the beam crosses it
  var CUT_AT_EDGE = [[EDGE * 0.5, 1], [EDGE, 0.65], [EDGE, 0]];

  var songs = [
    {
      id: 'porch-light-glow',
      title: 'Porch Light Glow',
      stems: [
        {
          id: 'other',
          src: DIR + 'Porch Light Glow (Gritty Vinyl)_other.m4a',
          // The melody carries through on both sides
          slackers: FULL,
          overachievers: FULL
        },
        {
          id: 'bass',
          src: DIR + 'Porch Light Glow (Gritty Vinyl)_bass.m4a',
          // Drums and bass drop out together on either side
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        },
        {
          id: 'drums',
          src: DIR + 'Porch Light Glow (Gritty Vinyl)_drums.m4a',
          // Drums and bass drop out together on either side
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        }
      ]
    },
    {
      id: 'dusty-crate-loop',
      title: 'Dusty Crate Loop',
      stems: [
        {
          id: 'other',
          src: DIR + 'Dusty Crate Loop (Tight Grit Mix)_other.m4a',
          slackers: FULL,
          overachievers: FULL
        },
        {
          id: 'bass',
          src: DIR + 'Dusty Crate Loop (Tight Grit Mix)_bass.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        },
        {
          id: 'drums',
          src: DIR + 'Dusty Crate Loop (Tight Grit Mix)_drums.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        }
      ]
    }
  ];

  Mediocrity.Songs = {
    list: songs,
    byId: function (id) {
      for (var i = 0; i < songs.length; i++) {
        if (songs[i].id === id) {
          return songs[i];
        }
      }
      return null;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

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
    if (Mediocrity.Music && typeof Mediocrity.Music.setMuted === 'function') {
      Mediocrity.Music.setMuted(muted);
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

### `notes/menu_copy.md`
```
title_zen: Zen Mode  
title_arcade: Arcade  
title_settings: Settings  
title_credits: Credits  
desc_zen: Calm and very hard to lose.  
desc_arcade: More commuters, more attention needed.  
desc_settings: Adjust game settings.  
desc_credits: Credits and thank yous.  
theme_heading: Choose a Theme  
easy: Easy  
easy_desc: Simple gameplay.  
medium: Medium  
medium_desc: Balanced gameplay.  
hard: Hard  
hard_desc: Challenging gameplay.  
music_volume: Music Volume  
sfx_volume: SFX Volume  
tracks: Tracks  
in_rotation: In rotation  
back: Back  
credits_thanks: Thanks for playing!  
credits_site: Visit appsbydan.com  
credits_donate: Buy me a coffee  
credits_helpers: Thanks to our helpers, coming soon.
```

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
