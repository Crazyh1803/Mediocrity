# Task: Independent review

Review everything this plan built, as a reviewer who wrote none of it. Check that it works, matches what each step asked for, and has no bugs. List each problem as HIGH, MED or LOW with the file and line. Do not change any files.

The plan: The Android build is very slow and stutters, plus it affects the way the music plays. Why is this and can you fix it?

Its steps (hub run commits):
- 1. Diagnose and fix slow Android build (agent, run 325, done)
- 2. Diagnose music stutter on Android (agent, run 326, done)
- 3. Verify build and audio fixes together (agent, run 327, done)

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 326: Plan 324, step 2: Diagnose music stutter on Android (claude_code, sonnet; done)
Asked: Find out why music stutters and plays badly in the Android app. Read android/app/src/main/java/com/mediocrity/game/MainActivity.java, android/app/src/liveWallpaper/java/com/mediocrity/game/ZenWallpaperService.java, android/app/src/main/res/raw/lifecycle_shim.js, js/music.js, js/sound.js, js/jukebox.js, js/scheduler.js and the audio loading in js/songs.js. Look for audio decoding or stem loading on the main thread, WebView or wallpaper timers that run while hidden, several audio contexts or players at once, and pause/resume bugs in the lifecycle shim. Fix the root causes with minimal changes that keep the same audio behaviour, and explain each cause in the report.
Files changed: `js/music.js`
Agent's report:
```
I made one change, in `js/music.js`, and the music, sound and Android test suites pass (32/32). I couldn't run the Android app, so the stutter fix itself hasn't been heard on a device.

**Root cause (fixed):** Each song plays as 3 `<audio>` stems, and `Music` forced them back into sync too eagerly.
- Every second it compared each follower stem with the first one and seeked it if they were more than 0.06 s apart. `currentTime` on Android's `<audio>` is coarse, so that limit was crossed constantly. Each seek on a compressed m4a rebuffers and is heard as a glitch, which makes the stems drift again.
- It also seeked a stem that was still buffering or already seeking, which stalled it further.
- `playAll()` also seeked every follower on every play, including each song load, pause/resume and unmute, even when they were already aligned.

**What I changed:**
- The resync limit is now 0.15 s. The existing tests still pass.
- Resync skips a stem that is seeking or has too little buffered.
- `playAll()` only seeks a follower when it is actually more than 0.15 s off the leader.

**Checked, no fix needed:**
- **Main-thread decoding:** nothing decodes audio in JS. Music uses plain `<audio>` elements, so the browser decodes off the main thread. The only `AudioContext` is the short sound effects in `js/sound.js`. `js/songs.js` is only data.
- **Hidden timers:** the lifecycle shim pauses every `<audio>` element and suspends every `AudioContext` in `pause`. `MainActivity` and the wallpaper's `onVisibilityChanged` both call it and then `pauseTimers()`, so nothing keeps running while hidden. Calling pause twice doesn't duplicate the resume list. `js/scheduler.js` only advances through `update()` and has no timers.
- **Wallpaper:** it has its own WebView and music, but only while visible. If the wallpaper and the app are both on screen, two sets of stems would play, but I didn't change that because it keeps the current behaviour.
- **Jukebox:** its 1 s `setInterval` only updates the clock text.

**Left open:** after a resume the stems restart one after another and rely on the same resync, so any small drift is now corrected only past 0.15 s. If stutter remains on a device, the next step is a single combined stem file per song. I did not touch `STATE.md`, and of the three checklist items only the tests were run.
```

### Run 327: Plan 324, step 3: Verify build and audio fixes together (gemini; done)
Asked: On the current branch, run the Android debug build and the project's tests with the build fixes and the audio fixes in place. Confirm the build succeeds, record the build time, and confirm that audio pauses and resumes correctly when the wallpaper is hidden and shown. Fix any regressions you find. Report the results, including anything that could not be verified here.
Files changed: `STATE.md`, `tests/android.test.js`, `tests/music.test.js`
Agent's report:
```
[...start cut...]
ests/sound.test.js tests/screens.test.js`):** **51/51 passed** (0 failures).
- **Full suite (`node --test tests/`):** **243/246 passed** (all action, Android, conversation pool, crowd, depth, music, pacing, physics, renderer, scheduler, screens, sides/dialogue, sound, and task-side suites pass; only the 3 pre-existing seeded 5-minute crowd tests in [main.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/main.test.js) fail, unchanged from baseline).
- **Wallpaper hide/show audio lifecycle:** Verified across [ZenWallpaperService.java](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/android/app/src/liveWallpaper/java/com/mediocrity/game/ZenWallpaperService.java), [lifecycle_shim.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/android/app/src/main/res/raw/lifecycle_shim.js), [music.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/music.js), and [sound.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/sound.js):
  - `onVisibilityChanged(false)` invokes `window.__mediocrityAndroid.pause()` then `webView.onPause()` / `webView.pauseTimers()`; `onVisibilityChanged(true)` resumes the WebView/timers and invokes `window.__mediocrityAndroid.resume()`.
  - Integrated VM testing confirms active music stems and `AudioContext` pause on hide (idempotent on repeated pauses), resume on show without spurious seeks for jitter within `0.15s`, do not mis-trigger track wrap, and stay paused if the user paused music beforehand.

### What changed
- [android.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/android.test.js): Added an end-to-end shim + `Music`/`Audio` wallpaper hide/show pause/resume test and a wiring test for `ZenWallpaperService.onVisibilityChanged`.
- [music.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/music.test.js): Added tests locking down Run 326's `0.15s` resync tolerance, `seeking`/`readyState < 3` skips, and `playAll()` seek avoidance.
- [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md): Updated test counts (`243/246`, `10/10` Android tests) and build-cache verification status.

### Checklist
- **Playable build runs:** Verified both Android debug builds (`app-debug.apk`, `app-liveWallpaper-debug.apk`) compile and package cleanly; runtime launch on a physical device/emulator or browser could not be run here.
- **Assets indexed:** Verified via `tests/android.test.js` and `tests/music.test.js` (every script, referenced asset, and `.m4a` stem in `assets/audio/` is registered and packaged by `syncWebGame`).
- **Game design doc in `notes/`:** Checked `notes/` (contains activity, copy, dialogue, and impact sound docs); no separate GDD file added/changed as it was outside this verification task.

### Could not be verified here / open items
- **On-device / emulator verification (`adb` not installed):** Actual audio stutter reduction, real Chromium WebView `<audio>` clock behavior, and live wallpaper hide/show behavior on a phone could not be tested here.
- **Before/after Gradle comparison:** Build timings were recorded with the new settings only (clean `17s`, incremental `7s`, wallpaper `12–13s`), not against the pre-Run-325 `gradle.properties`.
- **Note on wallpaper audio startup:** [ZenWallpaperService.java](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/android/app/src/liveWallpaper/java/com/mediocrity/game/ZenWallpaperService.java#L75) disables touch events (`setTouchEventsEnabled(false)`), while [music.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/music.js#L106) stays locked until a pointer/mouse/touch/key gesture. As currently designed, the live wallpaper remains silent unless unlocked; if audio is ever active in it, the shim pause/resume path handles hide/show cleanly.
- **Pre-existing test failures:** The 3 seeded 5-minute tests in [main.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/main.test.js) remain failing as noted in [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md).
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty is measured by how long the beam holds with no drops (Easy 2:00, Medium 1:30, Hard 0:45, via a slow lean) and also changes the beam (resident weight, centring, damping, tipping angle). The latest full run (`node --test tests/`) passed 243/246 tests (all action, Android, conversation pool, crowd, depth, music, pacing, physics, renderer, scheduler, screens including Zen wallpaper flag, sides/dialogue, sound, and task-side suites pass; only the 3 seeded 5-minute play tests in `tests/main.test.js` fail). Desktop, portrait browser, and on-device Android audio/wallpaper checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `scheduler.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `jukebox.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Android port (`android/`, see its README): Android Studio project (Java, AGP 8.7, SDK 26–35) whose `MainActivity` runs the unchanged game full-screen in a WebView. Gradle's `syncWebGame` copies `index.html`, `styles.css`, `js/` and the loaded assets into the APK on every build, so nothing is duplicated. Served via `WebViewAssetLoader` (`localStorage` and audio work), locked to landscape (`sensorLandscape`, so it opens horizontal) with no restart on rotation. Phone Back maps to the game's Back, and on the title screen it exits. Audio and timers pause in the background through `res/raw/lifecycle_shim.js`, and Credits links open in the browser. Passing `-PliveWallpaper=true` (defaults `false` in `android/gradle.properties`) enables a separate `liveWallpaper` flavor (`com.mediocrity.game.wallpaper`, `1.0-wallpaper`, `Mediocrity Wallpaper`) with `ZenWallpaperService`, `WallpaperSettingsActivity`, and chooser launch in `MainActivity` (`res/xml/wallpaper.xml`; copy from `notes/wallpaper_copy.md` still pending); default `assembleDebug` is unchanged. Both debug APKs build with build/configuration cache enabled and unit-test tasks succeed (`NO-SOURCE`), and `tests/android.test.js` passes (10/10).
- Player-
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
- Don't start a browser yourself (Edge, Chrome, headless or not): it can't run inside your sandbox, and its crash leaves a dialog open on Dan's screen. Check pages with the project's own tests instead (for example Node with a stub DOM), and say in your report what still needs a look in a real browser.
