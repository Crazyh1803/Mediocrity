# Task: Record the split decision

Add a short entry to decisions.md and update STATE.md: left side is fun activities, right side is work activities, figures can talk across the centre line, and list the milestone 1 files changed. Keep it under 15 lines total. Do not change any code.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 239: Plan 232, step 7: Figure-to-figure speech (codex; done)
Asked: Read notes/stick_dialogue.md. When two figures get within a set distance, show a speech bubble with a line from the file, for pairs on the same side and across sides. Draw bubbles in js/renderer.js or js/hud.js, and track cooldowns in js/crowd.js so bubbles do not flicker. No new dependencies; touch only js/crowd.js, js/renderer.js and js/hud.js.
Files changed: `STATE.md`, `js/crowd.js`, `js/renderer.js`
Agent's report:
```
Figures within 0.45 beam units can now exchange lines from `notes/stick_dialogue.md`, whether they’re on the same side or opposite sides. One bubble appears at a time, and cooldowns prevent rapid retriggers.

[Crowd logic](/C:/Users/dwhit/AgentHubProjects/Mediocrity/js/crowd.js:1717) handles pairing, replies, and cooldowns. [Renderer](/C:/Users/dwhit/AgentHubProjects/Mediocrity/js/renderer.js:2530) draws and wraps the bubbles. Updated [STATE.md](/C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md:18).

Focused checks passed for all 12 lines, both pair types, timing, and portrait and landscape wrapping. The full suite passed 170 of 171 tests. The seed‑1 soft-reset failure also reproduced on the unchanged code.

**Delegated** Independent review to Claude via `ak-review`. Verdict **APPROVE**.
```

### Run 240: Plan 232, step 8: Tests for sides and dialogue (claude_code, sonnet; done)
Asked: Write tests for pickActivity(side) returning only the matching side's activities, for the side split in crowd spawning, and for the dialogue cooldown logic. Follow the test setup already in the project; if none exists, add the smallest runnable test file and say so. Do not change game behaviour.
Files changed: `STATE.md`, `tests/sides_dialogue.test.js`
Agent's report:
```
I added a new test file, `tests/sides_dialogue.test.js`, but **I haven't run it**. Both attempts to run `node` were refused because they needed approval, so I only checked the tests by reading them against the code.

## What changed
- **`tests/sides_dialogue.test.js` (new):** it follows the existing setup (`node:test`, game scripts loaded into a `vm` context, no dependencies). I used a separate file because `tests/crowd.test.js` doesn't load `data.js`.
  - **`pickActivity(side)`:** each side returns every one of its own activities and none from the other, with both a controlled and the default random source. Anything that isn't a crowd side returns `null`.
  - **Side split:** covers spawning left, right and on the centre line, the even split of starting residents, and arriving commuters, who keep their side and activity for life.
  - **Dialogue:** covers the line and reply, the range limit, figures that can't talk, the 10 s pair cooldown, the 0.6 s pause between bubbles, interrupted conversations, and line order against `notes/stick_dialogue.md`.
- **`STATE.md`:** added one line about the new tests, marked as not yet run.

Game code is unchanged, and nothing is committed.

**Delegated:** none; this was a single test file. I didn't run `ak-review`, so there is no review verdict.

## Left open
- **Run the tests:** `node --test tests/sides_dialogue.test.js`, then `node --test tests/` for the full suite.
- **Known failure:** runs 238 and 239 reported a seed-1 soft-reset failure in `tests/main.test.js`. I didn't touch it or re-check it.
- **Copied timings:** the speech range, line length, pause and cooldown are private to `js/crowd.js`, so the test repeats their values. If you retune them, update the test too.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty is measured by how long the beam holds with no drops (Easy 2:00, Medium 1:30, Hard 0:45, via a slow lean) and also changes the beam (resident weight, centring, damping, tipping angle); runs 224 and 225 and their tests have not been run yet. Run 226 added the jukebox bar and Settings > Background Tracks; its tests have not been run either (node was not allowed in that session). The last full run passed 163 tests (`node --test tests/`), covering screen navigation/Back, Easy/Medium/Hard commuter tuning, Zen no-fail, Settings `localStorage` persistence, track rotation, and both registered songs (`Porch Light Glow`, `Dusty Crate Loop`). Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `jukebox.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Crowd sides: each figure keeps its spawn-side affiliation (`fun` or `work`) and an activity with a drawn pose or prop. Nearby figures can show dialogue from `notes/stick_dialogue.md` within or across sides, with one speech bubble at a time and cooldowns between lines. `notes/work_activities.md` holds no list, so the WORK descriptions in `data.js` need review.
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Each step up also makes residents heavier (0.15 / 0.3 / 0.5), weakens the beam's centring pull and damping, and lowers the tipping angle (18 / 16 / 14 deg), all in the `Config.ARCADE` table. Arcade's lean (`levelSeconds` 120 / 90 / 45; `stepLean` in `js/physics.js`) builds a torque from zero each round so the beam tips after that long without drops. After a tip it builds toward the other side, and it swings within ±`LEAN_CAP_FRACTION` of the tipping torque. Whil
[...rest of STATE.md cut...]

## Recent decisions
- Music: stem songs that follow the beam (first song: Porch Light Glow): **Data:** songs live in `js/songs.js` (`Mediocrity.Songs.list`). Each has an `id`, a `title` and `stems`; each stem has a `src` in `assets/audio/` and a mix curve per…
- Plan 213: menus, Zen and Arcade, Settings, Credits, second song: **Screens:** `js/main.js` opens on `title` (Zen Mode, Arcade, Settings, Credits). Zen goes to theme select (`Config.ZEN.THEMES`, only Everyday Desk for now), Arcade to diff…
- Crowd rules (run 206): commuters become residents: Replaces the crossing, occupancy, turn-taking, hangout and refill rules of plans 181/196 and runs 194/204.
- Milestone 2: crowd, first part (commute waves): **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- Plan 181: jumping: **Landing:** a ballistic arc (`Physics.createJumpArc`) to `PHYSICS.GROUND_Y`; the figure is then an `idle` resident on that side.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).
- Plan 196: poses, idle movement and drift labels: **Poses:** residents hold a pose from `Config.CROWD.POSES` (`arms-up`, `leaning`, `hands-on-hips`, `sitting`, `arms-folded`) for `POSE_DURATION_*` s; a centre visitor may hold `figure.pose…
- Plan 196: plank object interaction: **Decoupled input:** `js/main.js` passes resting items to `Crowd.update(crowd, dt, theta, objects)` as plain `{ id, x, radius, mass }` in beam units (falling and carried items excluded), so `crowd.js`…

## Files named in the task
### `STATE.md`
```
# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty is measured by how long the beam holds with no drops (Easy 2:00, Medium 1:30, Hard 0:45, via a slow lean) and also changes the beam (resident weight, centring, damping, tipping angle); runs 224 and 225 and their tests have not been run yet. Run 226 added the jukebox bar and Settings > Background Tracks; its tests have not been run either (node was not allowed in that session). The last full run passed 163 tests (`node --test tests/`), covering screen navigation/Back, Easy/Medium/Hard commuter tuning, Zen no-fail, Settings `localStorage` persistence, track rotation, and both registered songs (`Porch Light Glow`, `Dusty Crate Loop`). Desktop and portrait browser checks remain unverified.

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `jukebox.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

## Crowd and HUD
- Crowd sides: each figure keeps its spawn-side affiliation (`fun` or `work`) and an activity with a drawn pose or prop. Nearby figures can show dialogue from `notes/stick_dialogue.md` within or across sides, with one speech bubble at a time and cooldowns between lines. `notes/work_activities.md` holds no list, so the WORK descriptions in `data.js` need review.
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Each step up also makes residents heavier (0.15 / 0.3 / 0.5), weakens the beam's centring pull and damping, and lowers the tipping angle (18 / 16 / 14 deg), all in the `Config.ARCADE` table. Arcade's lean (`levelSeconds` 120 / 90 / 45; `stepLean` in `js/physics.js`) builds a torque from zero each round so the beam tips after that long without drops. After a tip it builds toward the other side, and it swings within ±`LEAN_CAP_FRACTION` of the tipping torque. While it runs, the crowd's pull is capped at `LEAN_CROWD_SHARE` (10%) of the tipping torque. Zen has no lean and resets to the default `Config.PHYSICS` beam and resident weight. Zen starts with six residents and keeps its slower waves and walking. Residents walk past one another and fade out when walking or jumping off.
- Residents stroll, talk in groups, pose, flow through yoga, sit in a butterfly pose to meditate, dance, and spar in pairs. They lean on objects, swim in mugs, sit on books, and read notes. The director prioritizes an item use when one is overdue.
- Carried objects weigh at the carrier while on the plank. If walking off either end would exceed the balance limit, a resident can jump from a safe takeoff point. The carried item fades and is removed with the resident.
- `tests/sides_dialogue.test.js` covers `Data.pickActivity(side)`, the side split on spawn and arrival, and dialogue range and cooldowns (it mirrors the private `SPEECH_*` timings); written but not yet run.
- Three seeded five-minute game-loop tests check crowd activity, item use and carries. Single-drop tests cover coffee use and light-item removal. Renderer tests cover activities, fading jumpers and starting spacing in portrait.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble (the drifting side pulses; no side name labels), status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests pass; not yet heard in a browser. No default material: an unknown one is silent.
- Music (`js/songs.js` data, `js/music.js` = `Mediocrity.Music`): looping `<audio>` stems with per-side tilt mix curves (see decisions.md) for both registered songs (`Porch Light Glow` and `Dusty Crate Loop`; no third song's stems exist in `assets/audio/`). Drums and bass thin near the Golden Mean edge on both sides and cut once crossed; melody stays. `Mediocrity.Settings` persists volumes and excluded tracks in `localStorage` (`mediocrity.settings`), and `Music.next()`/`prev()` skip excluded tracks. `Music.setPaused`/`isPaused`/`position`/`onChange` drive the jukebox.
- Jukebox bar (`js/jukebox.js`, `Mediocrity.Jukebox`, styles in `styles.css`): DOM bar pinned top-centre on every screen (own row under the top buttons below 720 px wide) with previous / play-pause / next, an elapsed-time LCD (blinks while paused) and a scrolling `N. Artist - Title` marquee. Settings shows Music/SFX volume and a `Background Tracks` row (`n/m In rotation`) that opens the `tracks` screen: one row per song (title; artist · In rotation/Off · Now playing), tap to toggle, at least one stays on.
- `tests/physics.test.js` covers torque, damping, mass tiers, zones, soft reset, playtime clock, jump arcs, and classic-script/`file://` checks on `index.html` and `js/*.js`; `goldenMeanStreak` resets on leaving the Golden Mean and in `resetWorld`.

## Broken or unfinished
- Settings volume controls use stepped buttons (automated `localStorage` persistence tests pass; browser check still open). Only two songs exist; no third song's stems are in `assets/audio/`. Both songs have `artist: 'Unknown Artist'` in `js/songs.js` until the real artist names are supplied.
- Crowd, not started: overachiever figure (one brisk walker to `x = ±0.92` who stands there), cleanup crew (carry off expired items).
- Playtime is not saved between sessions; Vibe Pack drawer is a later milestone (tapping the clock currently drops an item).

## Next
- Run `node --test tests/` (runs 224–226 untested; run 226 updated the Settings test and added a jukebox test in `tests/screens.test.js`). Check in a browser that the jukebox bar does not crowd the title heading or the game HUD in portrait. New `tests/main.test.js` checks expect a tip within ±15% of 120 / 90 / 45 s with no drops; the crowd tests there switch the lean off.
- Listen in a browser: title/menu navigation, stems in sync, fade speed, mix levels against impact sounds.
- Open `index.html` on desktop and in a narrow portrait window to check title menu, poses, coffee swimmers, fading carriers and crowd spacing.
- Check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

## Watch out for
- Expired items still need to be removed. Heavier items may need counterweights before a resident can carry them away.
- Keep `world.crowd === crowd.figures`: soft reset only slides off `world.crowd`.
- The level bubble moves toward the heavy (low) side so it points at the active zone, unlike a real spirit level.
- `slackers`/`overachievers` remain as internal zone ids (`config.js`, `physics.js`, `data.js`, `hud.js`, tests); they are not shown to players.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #240 Plan 232, step 8: Tests for sides and dialogue: claude_code, done; tests/sides_dialogue.test.js
- #239 Plan 232, step 7: Figure-to-figure speech: codex, done; js/crowd.js, js/renderer.js
- #238 Plan 232, step 6: Activity poses and props: gemini, done; js/renderer.js
- #237 Plan 232, step 5: Split crowd into two sides: claude_code, done; js/config.js, js/crowd.js
- #236 Plan 232, step 4: Activity data model: claude_code, done; js/config.js, js/data.js
- #235 Plan 232, step 3: Stick-figure dialogue lines: ollama, done; notes/stick_dialogue.md
- #234 Plan 232, step 2: Fun activity list: ollama, done; notes/fun_activities.md
- #233 Plan 232, step 1: Work activity list: ollama, done; notes/work_activities.md
```

- `decisions.md` (doc, 10470 bytes)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
