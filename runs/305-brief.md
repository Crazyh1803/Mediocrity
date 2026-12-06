# Task: Document the wallpaper build option

Add a section to android/README.md that explains the -PliveWallpaper=true build command, how to set the wallpaper on the device, and how the zen flag works. Add one entry to decisions.md recording that the wallpaper variant is opt-in and has no object dropping. Keep the edit short.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 303: Plan 292, step 7: Add a settings activity for the wallpaper (claude_code, sonnet; done)
Asked: Add a minimal WallpaperSettingsActivity in android/app/src/main/java/com/mediocrity/game/ that shows the wallpaper_settings_hint text and a button that opens the live wallpaper chooser. Register it in AndroidManifest.xml for the wallpaper variant only, and use it as the settingsActivity in res/xml/wallpaper.xml. Do not add dependencies.
Files changed: `android/app/src/liveWallpaper/AndroidManifest.xml`, `android/app/src/main/java/com/mediocrity/game/WallpaperSettingsActivity.java`, `android/app/src/main/res/values/strings.xml`
Agent's report:
```
I added `WallpaperSettingsActivity` and registered it for the wallpaper variant only, but I couldn't build or test it. Gradle needs an approval I can't give in this session.

- **Activity:** `WallpaperSettingsActivity.java` is in `main/java/com/mediocrity/game/`. It shows `wallpaper_settings_hint` and has a button that opens the live wallpaper chooser, preselecting `ZenWallpaperService`. It builds its layout in code and adds no dependencies.
- **Registration:** the `<activity>` entry is in `liveWallpaper/AndroidManifest.xml`. `res/xml/wallpaper.xml` already pointed its `settingsActivity` at this class, so I left it alone.
- **Placeholder string, needs your decision:** `notes/wallpaper_copy.md` still has no copy, so `wallpaper_settings_hint` didn't exist. I added a placeholder to `main/res/values/strings.xml`: "Choose Mediocrity as your live wallpaper." Replace it with line 3 of the notes once that copy is written.
- **Button label:** the button uses the system "OK" text because there's no string for it yet.
- **Run to verify:** `android\gradlew.bat -p android assembleDebug -PliveWallpaper=true`, then `assembleDebug` without the flag.
- **STATE.md:** not updated.
```

### Run 304: Plan 292, step 8: Test the zen flag and both Gradle variants (gemini; done)
Asked: Add a test for the wallpaper flag from step 1 that confirms object dropping is off and that the default zen mode still drops objects. Use the project's existing test setup, with no new dependencies. Then run the build and test commands for both the default and the wallpaper variant, and report pass or fail with the failing output lines. Fix any failures you cause.
Files changed: `STATE.md`, `tests/screens.test.js`
Agent's report:
```
I am building and testing the default Android variant now; I will report the result and test the wallpaper variant once it completes.
Default Android variant built and passed (`BUILD SUCCESSFUL`). Building and testing the `liveWallpaper` variant now.
### Changes
- Added a wallpaper-flag test (`wallpaper flag disables object dropping in Zen mode while default Zen still drops objects`) to [screens.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/screens.test.js#L952-L1034) and wired `location.search` into `bootUI()` ([screens.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/screens.test.js#L251)) with no new dependencies. It verifies:
  - Default Zen mode (`?` empty and `?wallpaper=0`) leaves `Config.ZEN.NO_DROPS === false`, reports `canDropNow === true`, and drops objects on both mouse click and touch lift.
  - Wallpaper flags (`?wallpaper=1` and `?wallpaper=true`) set `Config.ZEN.NO_DROPS === true`, report `canDropNow === false`, and block mouse click, touch lift, and `Input.triggerDrop()` in Zen mode while leaving Arcade drops unaffected.
- Updated [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md#L6-L15) with the updated test count and verified Gradle build status for both variants (kept at 59 lines).

### Build and test results
- **Node tests (`node --test tests/screens.test.js tests/android.test.js`):** PASS — 23/23 (15/15 in `tests/screens.test.js`, 8/8 in `tests/android.test.js`).
- **Full Node suite (`node --test tests/`):** 239/242 PASS, 3 pre-existing FAIL in [main.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/main.test.js#L206-L257) (unchanged from before this run):
  - `five minutes of play: residents live on the plank and use the items (seed 2)` — `AssertionError [ERR_ASSERTION]: ... 1 !== 0` (`softResets: 1`, `tests/main.test.js:221`)
  - `five minutes of play: residents live on the plank and use the items (seed 3)` — `AssertionError [ERR_ASSERTION]: ... 1 !== 0` (`softResets: 1`, `tests/main.test.js:221`)
  - `over five minutes all the activities and item uses happen` — `AssertionError [ERR_ASSERTION]: ... actual: false, expected: true` (`tests/main.test.js:257`)
- **Default Android variant (`.\android\gradlew.bat -p android assembleDebug testDebugUnitTest`):** PASS (`BUILD SUCCESSFUL in 14s`; `testDebugUnitTest NO-SOURCE`; built `android/app/build/outputs/apk/debug/app-debug.apk`).
- **Wallpaper Android variant (`.\android\gradlew.bat -p android assembleDebug testLiveWallpaperDebugUnitTest -PliveWallpaper=true`):** PASS (`BUILD SUCCESSFUL in 13s`; `testLiveWallpaperDebugUnitTest NO-SOURCE`; built `android/app/build/outputs/apk/liveWallpaper/debug/app-liveWallpaper-debug.apk`).

### Files changed
- [tests/screens.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/screens.test.js)
- [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md)

### Left open
- `notes/wallpaper_copy.md` still lacks the 3 copy lines from earlier steps (wallpaper label, description, and settings hint placeholder in `strings.xml`), and the 3 pre-existing seeded 5-minute play tests in `tests/main.test.js` remain failing.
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
- Scheduler tuning values: Seconds of play, in `Config.SCHEDULER`. Picked from the Plan 273 brief and code reasoning; not yet playtested.
- Scheduler: when animations and conversations start: `js/scheduler.js` gates side actions, yoga, meditating, dancing and sword fights ("animations"), and talk groups and speech bubbles ("conversations"). Item uses, carries, standing poses…
- Task sides: play left, work right: A task's list follows where it happens, not where the figure spawned (replaces "Figures keep their side for life" below). Its whole span must stay on that half of `CENTRE_LINE_X`; walks to find room sta…
- Plan 232 (Milestone 1): fun/work crowd split and cross-centre dialogue: **Sides:** left side is fun activities (`Config.SIDES.FUN`, `'fun'`), right side is work activities (`Config.SIDES.WORK`, `'work'`). Each figure keeps its spawn-side…
- Stick figure actions: 20 per side, no overlap, no swimming: **Actions:** 20 work and 20 fun entries in `js/data.js` (mirrored in `notes/*_activities.md`), each with a `reach` `[behind, ahead]` in figure heights. Figures keep their side f…
- Music: stem songs that follow the beam (first song: Porch Light Glow): **Data:** songs live in `js/songs.js` (`Mediocrity.Songs.list`). Each has an `id`, a `title` and `stems`; each stem has a `src` in `assets/audio/` and a mix curve per…
- Plan 213: menus, Zen and Arcade, Settings, Credits, second song: **Screens:** `js/main.js` opens on `title` (Zen Mode, Arcade, Settings, Credits). Zen goes to theme select (`Config.ZEN.THEMES`, only Everyday Desk for now), Arcade to diff…
- Crowd rules (run 206): commuters become residents: Replaces the crossing, occupancy, turn-taking, hangout and refill rules of plans 181/196 and runs 194/204.
- Milestone 2: crowd, first part (commute waves): **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- Plan 181: jumping: **Landing:** a ballistic arc (`Physics.createJumpArc`) to `PHYSICS.GROUND_Y`; the figure is then an `idle` resident on that side.

## Files named in the task
### `android/README.md`
```
# Mediocrity for Android

This is an Android app that runs the same web game (`../index.html`, `../js/`, `../styles.css`, the
audio stems and the two generated textures) full-screen in a WebView. The game code isn't copied
into this folder. Each build syncs it from the project root into `app/build/generated/webgame/www`,
so the phone build always matches the browser build.

## Build
Requirements: Android Studio (Ladybug or newer) with Android SDK 35 and JDK 17.

1. In Android Studio choose **Open** and select this `android/` folder. Let Gradle sync. AGP 8.7 needs
   Gradle 8.9+. If Studio asks which Gradle to use, accept its suggestion, or run
   `gradle wrapper --gradle-version 8.11.1` here once to create `gradlew`.
2. Plug in a phone with USB debugging on, then press **Run**. You can also build with
   `./gradlew assembleDebug` and install `app/build/outputs/apk/debug/app-debug.apk`.
3. To publish, use **Build > Generate Signed App Bundle** with your own keystore. Keep keystores out
   of git; `.gitignore` already excludes them.

## How it behaves on a phone
- It's served from `https://appassets.androidplatform.net/assets/www/` through `WebViewAssetLoader`,
  so `localStorage` (Settings and track choices) and `<audio>` work the same way they do in a
  browser. No network permission is needed.
- It runs full-screen, keeps the screen on, and is locked to landscape (`sensorLandscape` in the
  manifest: opens horizontal, and flips between the two landscape directions with the sensor).
  The activity isn't recreated on rotation, so a run survives flipping the phone.
- **Back** works like the game's Back on menus and in play (in play it returns to the menu). On the
  title screen, Back leaves the app.
- Going home, locking the phone or taking a call pauses the music and timers. They resume when you
  come back. This is handled by `res/raw/lifecycle_shim.js`, which runs before the game's scripts.
  It wraps `Audio`/`AudioContext` only to track the players so it can pause them.
- Credits links open in the phone's browser.
- Long-press text selection and overscroll glow are turned off so touch-and-drag aiming feels like
  the browser version.

`tests/android.test.js` checks that every file the game loads is included in the build's copy list,
and it tests the shim's pause, resume and Back handling.
```

- `decisions.md` (doc, 15327 bytes)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
