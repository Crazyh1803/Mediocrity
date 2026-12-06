# Task: Add WallpaperService that hosts zen mode

In android/app/src/main/java/com/mediocrity/game/, add ZenWallpaperService extending WallpaperService. Its engine loads the web game's zen mode with the wallpaper flag from step 1 in a WebView (reuse lifecycle_shim.js and the same asset loading as MainActivity). It pauses and resumes on visibility change, and the WebView is destroyed when the engine is destroyed. Compile this class only in the wallpaper variant from step 2, or guard it so the default build is unchanged.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 298: Plan 292, step 2: Add wallpaper build option to Gradle (gemini; done)
Asked: In android/app/build.gradle and android/gradle.properties, add an opt-in build option, a Gradle property such as -PliveWallpaper=true, that produces a separate live-wallpaper variant: its own applicationId suffix, app label and versionName suffix. The default build must stay identical. Do not add dependencies. Keep the existing Gradle wrapper.
Files changed: `STATE.md`, `android/app/build.gradle`, `android/gradle.properties`, `tests/android.test.js`
Agent's report:
```
Building the default Android debug APK to verify the default build stays identical; waiting for Gradle to finish.
Default debug APK built with no changes to manifest, resources, or Java compilation. Now building the `-PliveWallpaper=true` variant; waiting for Gradle to finish.
Added an opt-in `-PliveWallpaper=true` Gradle build option that produces a separate live-wallpaper Android variant without affecting the default build, dependencies, or Gradle wrapper.

### What changed
- [android/gradle.properties](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/android/gradle.properties): Added `liveWallpaper=false` as the default build property.
- [android/app/build.gradle](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/android/app/build.gradle#L12-L51): Read `providers.gradleProperty('liveWallpaper')`; when `true`, registers a `liveWallpaper` product flavor (`dimension 'mode'`) with:
  - `applicationIdSuffix '.wallpaper'` → `com.mediocrity.game.wallpaper`
  - `versionNameSuffix '-wallpaper'` → `1.0-wallpaper`
  - `resValue 'string', 'app_name', 'Mediocrity Wallpaper'` (overrides `app_name` without modifying `strings.xml` or `AndroidManifest.xml`)
  - Automatically provides the `android/app/src/liveWallpaper/` source set for subsequent wallpaper service/manifest/resource files.
- [tests/android.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/android.test.js#L137-L149): Added a test covering the default `liveWallpaper=false` setting and variant configuration.
- [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md#L15): Updated the Android port entry to reflect the new build option, passing builds, and passing tests.

### Verification
- `android\gradlew.bat -p android assembleDebug` succeeded; default variant remained identical (`variantName: "debug"`, `applicationId: "com.mediocrity.game"`, `versionName: "1.0"`, `app_name: "Mediocrity"`, `app-debug.apk`, with manifest/resource/Java compilation tasks `UP-TO-DATE`).
- `android\gradlew.bat -p android assembleDebug -PliveWallpaper=true` succeeded and produced `android/app/build/outputs/apk/liveWallpaper/debug/app-liveWallpaper-debug.apk` (`variantName: "liveWallpaperDebug"`, `applicationId: "com.mediocrity.game.wallpaper"`, `versionName: "1.0-wallpaper"`, `app_name: "Mediocrity Wallpaper"`).
- `node --test tests/android.test.js` passed (7/7).

### Open
- The `liveWallpaper` variant currently packages the same launcher activity; the `WallpaperService`, manifest `<service>` entry, and wallpaper metadata XML will go into `android/app/src/liveWallpaper/` in the next step.
```

### Run 299: Plan 292, step 3: Write wallpaper label and description copy (ollama, qwen2.5-coder:14b-16k; done)
Asked: Write exactly 3 lines of short, plain English copy for an Android live wallpaper app that shows a calm, slow, zen-mode scene. Line 1: the app name (2-4 words). Line 2: a one-sentence description for the wallpaper picker (under 120 characters). Line 3: a one-sentence settings hint (under 80 characters). No quotes, no numbering, no extra text.
Files changed: `notes/wallpaper_copy.md`
Agent's report:
```
## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty is measured by how long the beam holds with no drops (Easy 2:00, Medium 1:30, Hard 0:45, via a slow lean) and also changes the beam (resident weight, centring, damping, tipping angle). The latest full run (`node --test tests/`) passed 236/239 tests (all action, Android, conversation pool, crowd, depth, music, pacing, physics, renderer, scheduler, screens, sides/dialogue, sound, and task-side suites pass; only the 3 seeded 5-minute play tests in `tests/main.test.js` fail). Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `scheduler.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `jukebox.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Android port (`android/`, see its README): Android Studio project (Java, AGP 8.7, SDK 26–35) whose `MainActivity` runs the unchanged game full-screen in a WebView. Gradle's `syncWebGame` copies `index.html`, `styles.css`, `js/` and the loaded assets into the APK on every build, so nothing is duplicated. Served via `WebViewAssetLoader` (`localStorage` and audio work), locked to landscape (`sensorLandscape`, so it opens horizontal) with no restart on rotation. Phone Back maps to the game's Back, and on the title screen it exits. Audio and timers pause in the background through `res/raw/lifecycle_shim.js`, and Credits links open in the browser. Passing `-PliveWallpaper=true` (defaults `false` in `android/gradle.properties`) enables a separate `liveWallpaper` flavor (`com.mediocrity.game.wallpaper`, `1.0-wallpaper`, `Mediocrity Wallpaper`); default `assembleDebug` is unchanged. Both debug APKs build and `tests/android.test.js` passes (7/7).
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Task sides (see `decisions.md`): play happens only left of the centre line, work only right, chosen by where the figure is (yoga, meditate, dance, swor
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

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
