# Task: Update project docs

Update STATE.md and decisions.md to describe the new menu structure, the Zen and Arcade rules, the Settings options, the Credits links, and the third song. Keep it brief and factual. Done when both files match the shipped behavior.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 220: Plan 213, step 7: Credits screen (codex; done)
Asked: Add a Credits screen with a thank-you line, a link to appsbydan.com, a Buy me a coffee link to https://buymeacoffee.com/appsbydan, and a placeholder section for future helper credits (text from notes/menu_copy.md). Links open in a new tab with rel noopener. Include a Back button to the title screen. Files: js/main.js, js/renderer.js, js/hud.js. Constraints: no new dependencies. Done when both links open correctly and Back returns to title.
Files changed: `STATE.md`, `js/hud.js`, `js/main.js`, `js/renderer.js`, `tests/screens.test.js`
Agent's report:
```
Added a Credits screen with “Thanks for playing!”, links to appsbydan.com and Buy Me a Coffee, and the helper credits placeholder. Both links use `target="_blank"` and `rel="noopener"`. Back returns to the title screen. No new dependencies.

Updated `js/main.js`, `js/renderer.js`, `js/hud.js`, `tests/screens.test.js`, and `STATE.md`.

All 153 tests passed. Claude approved the change through `ak-review`. Edge access was denied, so live tab opening remains unverified. The read-only `.git` directory also prevented feature branch creation.
```

### Run 221: Plan 213, step 8: Tests for menu, modes and settings (gemini; done)
Asked: Write automated tests for the new code: screen navigation and Back from every screen, the Easy/Medium/Hard commuter table, Zen never failing, settings persistence through localStorage, excluded tracks being skipped by the rotation, and the third song being registered. Use the project's existing test setup; if none exists, add the smallest test runner that matches it and say so. Done when the project's test command passes.
Files changed: `STATE.md`, `tests/music.test.js`, `tests/physics.test.js`, `tests/screens.test.js`
Agent's report:
```
[...start cut...]
whit/AgentHubProjects/Mediocrity/tests/screens.test.js#L675-L746)): added full-stack coverage (with audio/settings loaded) verifying navigation and Back from `zen`, `arcade`, `settings`, `credits`, and `game` (entered from both Zen theme select and all three Arcade difficulties), plus `Escape` back navigation on menu screens, history stack state, and game-loop start/stop.
- **Easy / Medium / Hard commuter table** ([screens.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/screens.test.js#L748-L855)): verifies exact `Config.ARCADE` table entries and monotonic difficulty progression (`sizePerSide`, `minFigures`, `maxFigures`, `waveIntervalScale`, `waveSizeMax`, `speedScale`) and asserts runtime `Crowd` behavior against every column (starting mirrored counts, walk speed, wave interval scaling, `waveSizeMax`, `maxFigures` cap, and `minFigures` leave floor).
- **Zen never failing** ([physics.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/physics.test.js#L515-L553), [screens.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/screens.test.js#L857-L916)): verifies `world.noFail` and Zen Mode from theme select never trigger a soft reset under sustained extreme imbalance on either left or right ends (clamping angle and zeroing outward velocity), contrasts against Arcade failing under the same load, and checks that switching from Zen back to Arcade restores failing behavior.
- **Settings persistence through `localStorage`** ([music.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/music.test.js#L290-L368), [screens.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/screens.test.js#L918-L984)): tests saving and reloading `mediocrity.settings` across fresh boots, music stem volume and SFX master gain wiring, volume clamping, mute precedence, corrupted/blocked `localStorage` resilience, and Settings screen UI stepping/wrapping plus the last-track exclusion guard.
- **Excluded tracks skipped by rotation** ([music.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/music.test.js#L370-L406), [screens.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/screens.test.js#L961-L975)): tests `Settings.rotation()` filtering and all-excluded fallback, `Music.next()` skipping excluded tracks (including jumping across a middle excluded track in a 3-song rotation), leader loop wrap-around in `Music.update()`, startup skipping an excluded default track, and `startMode()` switching away from an excluded active track.
- **Registered songs** ([music.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/music.test.js#L261-L288)): verifies 1:1 coverage between every `.m4a` file in `assets/audio/` and `Mediocrity.Songs.list`, and explicitly checks the newly registered `dusty-crate-loop` (`Dusty Crate Loop`) entry, its 3 stems, Golden Mean cut curves, and `Music.load('dusty-crate-loop')`.
- Updated [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md) with the new 163-test pass count and music/settings test status.

### Files changed
- [tests/music.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/music.test.js)
- [tests/physics.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/physics.test.js)
- [tests/screens.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/screens.test.js)
- [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md)

### Left open
- **Song count (2 vs. 3):** `assets/audio/` contains stems for two songs (`Porch Light Glow` and `Dusty Crate Loop`, added in run 215); there are no third-song stems in the folder. The new test verifies `dusty-crate-loop` and enforces that every `.m4a` file in `assets/audio/` is registered in `js/songs.js`, so adding a third song's stems later without registering it will fail the test.
- Live browser checks (audio playback/sync, real `localStorage` reload, external link tabs, portrait/desktop layout) remain unverified.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. All 163 automated tests pass (`node --test tests/`), covering screen navigation/Back, Easy/Medium/Hard commuter tuning, Zen no-fail, Settings `localStorage` persistence, track rotation, and both registered songs (`Porch Light Glow`, `Dusty Crate Loop`). Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Zen starts with six residents and keeps its slower waves and walking. Residents walk past one another and fade out when walking or jumping off.
- Residents stroll, talk in groups, pose, flow through yoga, sit in a butterfly pose to meditate, dance, and spar in pairs. They lean on objects, swim in mugs, sit on books, and read notes. The director prioritizes an item use when one is overdue.
- Carried objects weigh at the carrier while on the plank. If walking off either end would exceed the balance limit, a resident can jump from a safe takeoff point. The carried item fades and is removed with the resident.
- Three seeded five-minute game-loop tests check crowd activity, item use and carries. Single-drop tests cover coffee use and light-item removal. Renderer tests cover activities, fading jumpers and starting spacing in portrait.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble (the drifting side pulses; no side name labels), status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials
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
### `STATE.md`
```
# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. All 163 automated tests pass (`node --test tests/`), covering screen navigation/Back, Easy/Medium/Hard commuter tuning, Zen no-fail, Settings `localStorage` persistence, track rotation, and both registered songs (`Porch Light Glow`, `Dusty Crate Loop`). Desktop and portrait browser checks remain unverified.

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

## Crowd and HUD
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Zen starts with six residents and keeps its slower waves and walking. Residents walk past one another and fade out when walking or jumping off.
- Residents stroll, talk in groups, pose, flow through yoga, sit in a butterfly pose to meditate, dance, and spar in pairs. They lean on objects, swim in mugs, sit on books, and read notes. The director prioritizes an item use when one is overdue.
- Carried objects weigh at the carrier while on the plank. If walking off either end would exceed the balance limit, a resident can jump from a safe takeoff point. The carried item fades and is removed with the resident.
- Three seeded five-minute game-loop tests check crowd activity, item use and carries. Single-drop tests cover coffee use and light-item removal. Renderer tests cover activities, fading jumpers and starting spacing in portrait.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble (the drifting side pulses; no side name labels), status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests pass; not yet heard in a browser. No default material: an unknown one is silent.
- Music (`js/songs.js` data, `js/music.js` = `Mediocrity.Music`): looping `<audio>` stems with per-side tilt mix curves (see decisions.md) for both registered songs (`Porch Light Glow` and `Dusty Crate Loop`; no third song's stems exist in `assets/audio/`). Drums and bass thin near the Golden Mean edge on both sides and cut once crossed; melody stays. `Mediocrity.Settings` persists volumes and excluded tracks in `localStorage` (`mediocrity.settings`), and `Music.next()` skips excluded tracks. `tests/music.test.js` passes.
- `tests/physics.test.js` covers torque, damping, mass tiers, zones, soft reset, playtime clock, jump arcs, and classic-script/`file://` checks on `index.html` and `js/*.js`; `goldenMeanStreak` resets on leaving the Golden Mean and in `resetWorld`.

## Broken or unfinished
- Settings volume controls use stepped buttons (automated `localStorage` persistence tests pass; browser check still open). No third song audio stems exist in `assets/audio/`.
- Crowd, not started: overachiever figure (one brisk walker to `x = ±0.92` who stands there), cleanup crew (carry off expired items).
- Playtime is not saved between sessions; Vibe Pack drawer and a song picker (only `Config.AUDIO.MUSIC_SONG` for now) are later milestones (tapping the clock currently drops an item).

## Next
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
- #221 Plan 213, step 8: Tests for menu, modes and settings: gemini, done; tests/music.test.js, tests/physics.test.js, tests/screens.test.js
- #220 Plan 213, step 7: Credits screen: codex, done; js/hud.js, js/main.js, js/renderer.js +1 more
- #219 Plan 213, step 6: Settings screen and track rotation: claude_code, done; js/main.js, js/music.js, js/sound.js
- #218 Plan 213, step 5: Arcade mode difficulty select: codex, done; .ai/plans/arcade-difficulty.md, js/config.js, js/crowd.js +2 more
- #217 Plan 213, step 4: Zen Mode with theme select: claude_code, done; js/config.js, js/crowd.js, js/main.js +2 more
- #216 Plan 213, step 3: Title screen and back navigation: gemini, done; index.html, js/hud.js, js/input.js +4 more
- #215 Plan 213, step 2: Add third song to rotation: claude_code, done; js/songs.js
- #214 Plan 213, step 1: Menu copy draft: ollama, done; notes/menu_copy.md
```

- `decisions.md` (doc, 8746 bytes)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
