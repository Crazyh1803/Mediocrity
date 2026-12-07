# Task: Diagnose music stutter on Android

Find out why music stutters and plays badly in the Android app. Read android/app/src/main/java/com/mediocrity/game/MainActivity.java, android/app/src/liveWallpaper/java/com/mediocrity/game/ZenWallpaperService.java, android/app/src/main/res/raw/lifecycle_shim.js, js/music.js, js/sound.js, js/jukebox.js, js/scheduler.js and the audio loading in js/songs.js. Look for audio decoding or stem loading on the main thread, WebView or wallpaper timers that run while hidden, several audio contexts or players at once, and pause/resume bugs in the lifecycle shim. Fix the root causes with minimal changes that keep the same audio behaviour, and explain each cause in the report.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 325: Plan 324, step 1: Diagnose and fix slow Android build (claude_code, sonnet; done)
Asked: Find out why the Android build in android/ is very slow. Read android/build.gradle, android/app/build.gradle, android/gradle.properties, android/settings.gradle and android/gradle/wrapper/gradle-wrapper.properties. Check for missing Gradle daemon, parallel or caching settings, JVM heap limits, unneeded build variants or ABIs, debug-only settings in release, and large assets copied on every build. Apply the minimal safe fixes, then run the debug build with timing and report before and after times. Keep the diff small and don't add dependencies.
Files changed: `android/gradle.properties`
Agent's report:
```
I changed `android/gradle.properties`, but I couldn't run any Gradle build, so there are no before/after times.

Every `gradlew assembleDebug` attempt, from both Bash and PowerShell, was blocked and needed an approval this non-interactive session couldn't give.

**What I found**
- The JVM heap was 2 GB, which is tight for AGP and slows Gradle under memory pressure.
- Parallel execution, build caching and the configuration cache were all off. The daemon is on by default.
- `syncWebGame` copies about 73 MB of audio plus the PNGs into the APK on every build. It's a `Sync` task, so it's skipped when inputs are unchanged, and the audio is already stored uncompressed. I left it alone.
- There are no extra ABIs or variants in the default build, because the wallpaper flavor is off unless you pass `-PliveWallpaper=true`. Release isn't affected either, since `minifyEnabled false` is already set and nothing debug-only leaks into it.

**What I changed in `gradle.properties`**
- The JVM args are now `-Xmx4g -XX:MaxMetaspaceSize=1g`.
- I added `org.gradle.daemon=true`, `org.gradle.parallel=true`, `org.gradle.caching=true` and `org.gradle.configuration-cache=true`.

**Open items**
- To get the numbers, run `./gradlew assembleDebug` twice from `android/`. Do the first run with `git stash` applied to restore the old settings, and the second with the new ones.
- The configuration cache could fail if the custom `syncWebGame` task or the wallpaper conditional isn't compatible with it. If so, delete that one line.
- Checklist: I did none of the three checks, since this task only touched build settings. I didn't touch `STATE.md` because the project state hasn't changed.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty is measured by how long the beam holds with no drops (Easy 2:00, Medium 1:30, Hard 0:45, via a slow lean) and also changes the beam (resident weight, centring, damping, tipping angle). The latest full run (`node --test tests/`) passed 239/242 tests (all action, Android, conversation pool, crowd, depth, music, pacing, physics, renderer, scheduler, screens including Zen wallpaper flag, sides/dialogue, sound, and task-side suites pass; only the 3 seeded 5-minute play tests in `tests/main.test.js` fail). Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `scheduler.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `jukebox.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Android port (`android/`, see its README): Android Studio project (Java, AGP 8.7, SDK 26–35) whose `MainActivity` runs the unchanged game full-screen in a WebView. Gradle's `syncWebGame` copies `index.html`, `styles.css`, `js/` and the loaded assets into the APK on every build, so nothing is duplicated. Served via `WebViewAssetLoader` (`localStorage` and audio work), locked to landscape (`sensorLandscape`, so it opens horizontal) with no restart on rotation. Phone Back maps to the game's Back, and on the title screen it exits. Audio and timers pause in the background through `res/raw/lifecycle_shim.js`, and Credits links open in the browser. Passing `-PliveWallpaper=true` (defaults `false` in `android/gradle.properties`) enables a separate `liveWallpaper` flavor (`com.mediocrity.game.wallpaper`, `1.0-wallpaper`, `Mediocrity Wallpaper`) with `ZenWallpaperService`, `WallpaperSettingsActivity`, and chooser launch in `MainActivity` (`res/xml/wallpaper.xml`; copy from `notes/wallpaper_copy.md` still pending); default `assembleDebug` is unchanged. Both debug APKs build and unit-test tasks succeed (`NO-SOURCE`), and `tests/android.test.js` passes (8/8).
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_c
[...rest of STATE.md cut...]

## Recent decisions
- Live wallpaper: opt-in variant, no object dropping: Built only with `-PliveWallpaper=true` (separate `liveWallpaper` flavor and app id), so the default build is unchanged. It runs Zen with `?wallpaper=1`, which sets `Config.ZEN.NO_DROPS`…
- Scheduler tuning values: Seconds of play, in `Config.SCHEDULER`. Picked from the Plan 273 brief and code reasoning; not yet playtested.
- Scheduler: when animations and conversations start: `js/scheduler.js` gates side actions, yoga, meditating, dancing and sword fights ("animations"), and talk groups and speech bubbles ("conversations"). Item uses, carries, standing poses…
- Task sides: play left, work right: A task's list follows where it happens, not where the figure spawned (replaces "Figures keep their side for life" below). Its whole span must stay on that half of `CENTRE_LINE_X`; walks to find room sta…
- Plan 232 (Milestone 1): fun/work crowd split and cross-centre dialogue: **Sides:** left side is fun activities (`Config.SIDES.FUN`, `'fun'`), right side is work activities (`Config.SIDES.WORK`, `'work'`). Each figure keeps its spawn-side…
- Stick figure actions: 20 per side, no overlap, no swimming: **Actions:** 20 work and 20 fun entries in `js/data.js` (mirrored in `notes/*_activities.md`), each with a `reach` `[behind, ahead]` in figure heights. Figures keep their side f…
- Music: stem songs that follow the beam (first song: Porch Light Glow): **Data:** songs live in `js/songs.js` (`Mediocrity.Songs.list`). Each has an `id`, a `title` and `stems`; each stem has a `src` in `assets/audio/` and a mix curve per…
- Plan 213: menus, Zen and Arcade, Settings, Credits, second song: **Screens:** `js/main.js` opens on `title` (Zen Mode, Arcade, Settings, Credits). Zen goes to theme select (`Config.ZEN.THEMES`, only Everyday Desk for now), Arcade to diff…
- Crowd rules (run 206): commuters become residents: Replaces the crossing, occupancy, turn-taking, hangout and refill rules of plans 181/196 and runs 194/204.
- Milestone 2: crowd, first part (commute waves): **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.

## Files named in the task
- `android/app/src/liveWallpaper/java/com/mediocrity/game/ZenWallpaperService.java` (code, 8264 bytes, tags: android, app, src, liveWallpaper, java, com, mediocrity, game)

- `android/app/src/main/java/com/mediocrity/game/MainActivity.java` (code, 10047 bytes, tags: android, app, src, main, java, com, mediocrity, game)

### `android/app/src/main/res/raw/lifecycle_shim.js`
```
// Injected by the Android wrapper before the game's own scripts run.
// The game is unchanged; this only lets the app silence and restore audio
// when the phone leaves or returns to the game (home button, calls, lock).
(function () {
  'use strict';
  if (window.__mediocrityAndroid) {
    return;
  }

  var tracked = [];
  var contexts = [];
  var resumeMedia = [];

  var NativeAudio = window.Audio;
  if (typeof NativeAudio === 'function') {
    var TrackedAudio = function (src) {
      var el = arguments.length ? new NativeAudio(src) : new NativeAudio();
      tracked.push(el);
      return el;
    };
    TrackedAudio.prototype = NativeAudio.prototype;
    window.Audio = TrackedAudio;
  }

  ['AudioContext', 'webkitAudioContext'].forEach(function (name) {
    var Native = window[name];
    if (typeof Native !== 'function') {
      return;
    }
    var Tracked = function (options) {
      var ctx = options === undefined ? new Native() : new Native(options);
      contexts.push(ctx);
      return ctx;
    };
    Tracked.prototype = Native.prototype;
    window[name] = Tracked;
  });

  function allMedia() {
    var list = tracked.slice();
    var dom = document.querySelectorAll ? document.querySelectorAll('audio, video') : [];
    for (var i = 0; i < dom.length; i++) {
      if (list.indexOf(dom[i]) === -1) {
        list.push(dom[i]);
      }
    }
    return list;
  }

  window.__mediocrityAndroid = {
    pause: function () {
      allMedia().forEach(function (el) {
        if (!el.paused) {
          resumeMedia.push(el);
          el.pause();
        }
      });
      contexts.forEach(function (ctx) {
        if (ctx.state === 'running') {
          ctx.__androidSuspended = true;
          ctx.suspend();
        }
      });
    },
    resume: function () {
      var list = resumeMedia;
      resumeMedia = [];
      list.forEach(function (el) {
        var p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () {});
        }
      });
      contexts.forEach(function (ctx) {
        if (ctx.__androidSuspended) {
          ctx.__androidSuspended = false;
          ctx.resume();
        }
      });
    },
    // Android Back: go back one menu screen if the game allows it.
    back: function () {
      var app = window.Mediocrity && window.Mediocrity.app;
      var screens = app && app.screens;
      if (screens && typeof screens.canGoBack === 'function' && screens.canGoBack()) {
        screens.back();
        return true;
      }
      return false;
    }
  };
})();
```

- `js/jukebox.js` (code, 5583 bytes, tags: js)

- `js/music.js` (code, 11222 bytes, tags: js)

### `js/scheduler.js`
```
(function (root) {
  'use strict';

  // Shared timing for animations and conversations. Requires config.js (tuning
  // in Config.SCHEDULER). It only says when something may start and which
  // animations to prefer; crowd.js decides who does it, and where.
  //
  // Time is play time: it only passes through update(), which crowd.js calls
  // from its own update. One scheduler lasts a whole session, so what has been
  // shown survives a restart (see main.js).
  //
  // Channels: 'animation' and 'conversation'. After a start, a channel is due
  // again after a random gap of at least MIN_GAP_SEC, averaging AVG_GAP_SEC. It
  // stays due until something actually starts.
  //
  // Animations: each has a cooldown. Play and work share the starts: the side
  // that has had fewer goes next, unless it cannot for SIDE_WAIT_SEC. Unseen
  // animations are preferred only once NEW_ANIMATION_GAP_SEC has passed since
  // the last debut; until then seen ones go first.

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var Config = Mediocrity.Config;

  var CHANNELS = { ANIMATION: 'animation', CONVERSATION: 'conversation' };

  // Animated poses and sword fights are the same animation, to a player, as
  // these side actions (names in js/data.js)
  var ALIASES = { meditate: 'meditating', dance: 'dancing', spar: 'sword fighting' };

  var EPSILON = 1e-9;

  function animationId(name) {
    return Object.prototype.hasOwnProperty.call(ALIASES, name) ? ALIASES[name] : name;
  }

  function tuningFor(channel) {
    return channel === CHANNELS.CONVERSATION ? Config.SCHEDULER.CONVERSATION : Config.SCHEDULER.ANIMATION;
  }

  // Uniform from MIN_GAP_SEC to as far above AVG_GAP_SEC as the minimum is below
  function nextGap(scheduler, channel) {
    var tune = tuningFor(channel);
    return tune.MIN_GAP_SEC + scheduler.rng() * 2 * Math.max(0, tune.AVG_GAP_SEC - tune.MIN_GAP_SEC);
  }

  // options.rng: function returning a number in [0, 1); defaults to Math.random
  function createScheduler(options) {
    var opts = options || {};
    var dueAt = {};
    dueAt[CHANNELS.ANIMATION] = Config.SCHEDULER.ANIMATION.FIRST_SEC;
    dueAt[CHANNELS.CONVERSATION] = Config.SCHEDULER.CONVERSATION.FIRST_SEC;
    var sides = {};
    sides[Config.SIDES.FUN] = 0;
    sides[Config.SIDES.WORK] = 0;
    var starts = {};
    starts[CHANNELS.ANIMATION] = 0;
    starts[CHANNELS.CONVERSATION] = 0;
    return {
      rng: typeof opts.rng === 'function' ? opts.rng : Math.random,
      time: 0, // Seconds of play
      dueAt: dueAt,
      starts: starts, // How many have started, by channel
      sides: sides, // Animations started, by Config.SIDES
      shown: {}, // By animation id: the time it last started
      lastDebutAt: -Infinity // When an animation was last shown for the first time
    };
  }

  function update(scheduler, dt) {
    if (typeof dt === 'number' && dt > 0 && isFinite(dt)) {
      scheduler.time += dt;
    }
  }

  function isDue(scheduler, channel) {
    return scheduler.time >= scheduler.dueAt[channel] - EPSILON;
  }

  function started(scheduler, channel) {
    scheduler.starts[channel]++;
    scheduler.dueAt[channel] = scheduler.time + nextGap(scheduler, channel);
  }

  // True if an animation of that task side may start now
  function canAnimate(scheduler, side) {
    if (!isDue(scheduler, CHANNELS.ANIMATION)) {
      return false;
    }
    var other = side === Config.SIDES.FUN ? Config.SIDES.WORK : Config.SIDES.FUN;
    return scheduler.sides[side] <= scheduler.sides[other] ||
      scheduler.time - scheduler.dueAt[CHANNELS.ANIMATION] >= Config.SCHEDULER.SIDE_WAIT_SEC - EPSILON;
  }

  function hasBeenShown(scheduler, name) {
    return Object.prototype.hasOwnProperty.call(scheduler.shown, animationId(name));
  }

  function isCooledDown(scheduler, name) {
    return !hasBeenShown(scheduler, name) ||
      scheduler.time - scheduler.shown[animationId(name)] >= Config.SCHEDULER.ANIMATION_COOLDOWN_SEC - EPSILON;
  }

  // The activities (each with a name) off cooldown, as [preferred, others]
  function rankActivities(scheduler, activities) {
    var seen = [];
    var unseen = [];
    activities.forEach(function (activity) {
      if (isCooledDown(scheduler, activity.name)) {
        (hasBeenShown(scheduler, activity.name) ? seen : unseen).push(activity);
      }
    });
    var debutDue = scheduler.time - scheduler.lastDebutAt >=
      Config.SCHEDULER.NEW_ANIMATION_GAP_SEC - EPSILON;
    var first = debutDue ? unseen : seen;
    var second = debutDue ? seen : unseen;
    return first.length ? [first, second] : [second, first];
  }

  function recordAnimation(scheduler, name, side) {
    if (!hasBeenShown(scheduler, name)) {
      scheduler.lastDebutAt = scheduler.time;
    }
    scheduler.shown[animationId(name)] = scheduler.time;
    scheduler.sides[side]++;
    started(scheduler, CHANNELS.ANIMATION);
  }

  function recordConversation(scheduler) {
    started(scheduler, CHANNELS.CONVERSATION);
  }

  Mediocrity.Scheduler = {
    CHANNELS: CHANNELS,
    createScheduler: createScheduler,
    update: update,
    isDue: isDue,
    canAnimate: canAnimate,
    hasBeenShown: hasBeenShown,
    isCooledDown: isCooledDown,
    rankActivities: rankActivities,
    recordAnimation: recordAnimation,
    recordConversation: recordConversation,
    animationId: animationId
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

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
  // `artist` shows on the jukebox bar and in Settings > Background Tracks.
  // To add a song: drop its stems in assets/audio/ and add an entry below.
  // Files load through <audio src>, so this works from file:// too.
  var Mediocrity = root.Mediocrity = root.Mediocrity || {};
  var PHYSICS = (Mediocrity.Config && Mediocrity.Config.PHYSICS) || {};

  var DIR = 'assets/audio/';
  var ARTIST = 'DJ Cipher D';
  var EDGE = typeof PHYSICS.GOLDEN_MEAN_DEG === 'number' ? PHYSICS.GOLDEN_MEAN_DEG : 4.5;

  var FULL = [[0, 1]];
  // Thins slightly as the beam nears the Golden Mean edge, then drops out
  // completely once the beam crosses it
  var CUT_AT_EDGE = [[EDGE * 0.5, 1], [EDGE, 0.65], [EDGE, 0]];

  var songs = [
    {
      id: 'porch-light-glow',
      title: 'Porch Light Glow',
      artist: ARTIST,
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
      artist: ARTIST,
      stems: [
        {
          id: 'other',
          src: DIR + 'Dusty Crate Loop (Tighter Trim)_other.m4a',
          slackers: FULL,
          overachievers: FULL
        },
        {
          id: 'bass',
          src: DIR + 'Dusty Crate Loop (Tighter Trim)_bass.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        },
        {
          id: 'drums',
          src: DIR + 'Dusty Crate Loop (Tighter Trim)_drums.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        }
      ]
    },
    {
      id: 'midnight-hangang',
      title: 'Midnight Hangang',
      artist: ARTIST,
      stems: [
        {
          id: 'other',
          src: DIR + 'Midnight Hangang_other.m4a',
          slackers: FULL,
          overachievers: FULL
        },
        {
          id: 'bass',
          src: DIR + 'Midnight Hangang_bass.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        },
        {
          id: 'drums',
          src: DIR + 'Midnight Hangang_drums.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        }
      ]
    },
    {
      id: 'seoul-loop',
      title: 'Seoul Loop',
      artist: ARTIST,
      stems: [
        {
          id: 'other',
          src: DIR + 'Seoul Loop (Tight)_other.m4a',
          slackers: FULL,
          overachievers: FULL
        },
        {
          id: 'bass',
          src: DIR + 'Seoul Loop (Tight)_bass.m4a',
          slackers: CUT_AT_EDGE,
          overachievers: CUT_AT_EDGE
        },
        {
          id: 'drums',
          src: DIR + 'Seoul Loop (Tight)_drums.m4a',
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

- `js/sound.js` (code, 6325 bytes, tags: js)

## Checklist
This project's type asks for the checks below. Before you report, do the ones that apply to this task. In your report, say which you did and what you found, and which you couldn't do and why.
- Game design doc in notes/
- Playable build runs
- Assets indexed

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
