# Task: Add wallpaper build option to Gradle

In android/app/build.gradle and android/gradle.properties, add an opt-in build option, a Gradle property such as -PliveWallpaper=true, that produces a separate live-wallpaper variant: its own applicationId suffix, app label and versionName suffix. The default build must stay identical. Do not add dependencies. Keep the existing Gradle wrapper.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 297: Plan 292, step 1: Find zen mode and its drop logic (claude_code, sonnet; done)
Asked: Read the web game code in js/ (main.js, config.js, input.js, scheduler.js, physics.js, crowd.js, jukebox.js) and find how zen mode is enabled and where objects are dropped. Add a way to run zen mode with object dropping turned off, selected by a URL parameter or config flag, e.g. ?wallpaper=1. Leave the default game and zen mode unchanged. Do not touch android/ yet. Report the flag name and the file and line of the drop trigger.
Files changed: `js/config.js`, `js/input.js`
Agent's report:
```
Zen mode now has a no-drops option, selected with `?wallpaper=1` (or `?wallpaper=true`). The default game and normal Zen are unchanged. I didn't run the game in a browser. The test run printed no pass or fail counts, so the test status is unconfirmed.

- **Flag:** `?wallpaper=1`, read once at load into `Config.ZEN.NO_DROPS` (`js/config.js:426`). You can also set `NO_DROPS` to `true` in the config instead of using the URL.
- **How it works:** with the flag on, `canDropNow()` returns false when the mode is `zen` (`js/input.js:443`). Mouse, touch and keyboard drops all go through that check, so none of them can drop. Arcade is unaffected.
- **Drop trigger:** `attemptDrop()` at `js/input.js:455` calls `Mediocrity.Physics.dropObject(...)` at `js/input.js:473`. Click, touch lift and the `1`/`2`/`3` keys all lead there.
- **Zen start:** Zen starts from the theme screen in `js/main.js:611-620`, then `startMode('zen')` at `js/main.js:1280`, which applies `Config.ZEN` (no-fail and crowd tuning).
- **Still open:** the flag only blocks player drops. The drop-preview ghost and HUD dock may still show in wallpaper mode. I didn't touch `android/`, and `STATE.md` is not updated.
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
- Android port (`android/`, see its README): Android Studio project (Java, AGP 8.7, SDK 26–35) whose `MainActivity` runs the unchanged game full-screen in a WebView. Gradle's `syncWebGame` copies `index.html`, `styles.css`, `js/` and the loaded assets into the APK on every build, so nothing is duplicated. Served via `WebViewAssetLoader` (`localStorage` and audio work), locked to landscape (`sensorLandscape`, so it opens horizontal) with no restart on rotation. Phone Back maps to the game's Back, and on the title screen it exits. Audio and timers pause in the background through `res/raw/lifecycle_shim.js`, and Credits links open in the browser. Not built (no JDK/SDK on this machine; the Gradle wrapper isn't committed), and `tests/android.test.js` hasn't been run yet.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Task sides (see `decisions.md`): play happens only left of the centre line, work only right, chosen by where the figure is (yoga, meditate, dance, sword fights and reading count as play); `tests/task_sides.test.js` passes. Each side has 20 actions (`js/data.js`, `notes/*_activities.md`; drawings in `js/renderer.js`); figures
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
### `android/app/build.gradle`
```
plugins {
    id 'com.android.application'
}

// The game itself is NOT duplicated in this folder. Every build copies the
// live web game from the project root (index.html, styles.css, js/, and the
// assets the code loads) into build/generated/webgame/www, which is packaged
// as the APK's assets/www/. The phone build is therefore always an exact copy
// of the browser build.
def gameRoot = rootProject.file('..')
def webGameOut = layout.buildDirectory.dir('generated/webgame')

def syncWebGame = tasks.register('syncWebGame', Sync) {
    description = 'Copies the web game from the project root into the APK assets.'
    from(gameRoot) {
        include 'index.html'
        include 'styles.css'
        include 'js/**'
        include 'assets/audio/**'
        include 'assets/generated/*.png'
        exclude '**/.gitkeep'
    }
    into(webGameOut.map { it.dir('www') })
}

android {
    namespace 'com.mediocrity.game'
    compileSdk 35

    defaultConfig {
        applicationId 'com.mediocrity.game'
        minSdk 26
        targetSdk 35
        versionCode 1
        versionName '1.0'
    }

    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt')
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }

    sourceSets {
        main {
            assets.srcDir(webGameOut.get().asFile)
        }
    }

    androidResources {
        // Audio stems are already compressed; keep them stored so they stream.
        noCompress 'm4a', 'png'
    }
}

tasks.named('preBuild') {
    dependsOn syncWebGame
}

dependencies {
    // AndroidX pulls two Kotlin stdlib versions; the BOM makes them one.
    implementation platform('org.jetbrains.kotlin:kotlin-bom:1.8.22')
    implementation 'androidx.appcompat:appcompat:1.7.0'
    implementation 'androidx.webkit:webkit:1.12.1'
}
```

- `android/gradle.properties` (other, 109 bytes, tags: android)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
