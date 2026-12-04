# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty is measured by how long the beam holds with no drops (Easy 2:00, Medium 1:30, Hard 0:45, via a slow lean) and also changes the beam (resident weight, centring, damping, tipping angle); runs 224 and 225 and their tests have not been run yet. Run 226 added the jukebox bar and Settings > Background Tracks; its tests have not been run either (node was not allowed in that session). The last full run passed 163 tests (`node --test tests/`), covering screen navigation/Back, Easy/Medium/Hard commuter tuning, Zen no-fail, Settings `localStorage` persistence, track rotation, and the two songs registered at the time. Desktop and portrait browser checks remain unverified.

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `jukebox.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

## Crowd and HUD
- Crowd sides (see `decisions.md`): left spawns are `fun`, right are `work`, kept for life. Each side has 20 actions (`js/data.js`, `notes/*_activities.md`; drawings in `js/renderer.js`); figures pick a new one each time and otherwise just stand. Actions never overlap each other (they may cover a standing figure), and figures walk across the whole plank to find room. Nearby figures also talk (`notes/stick_dialogue.md`, mirrored in `js/crowd.js` `SPEECH_LINES`; 35 line-and-reply pairs, mostly small talk about their made-up lives, played in order and wrapped; one bubble at a time). Figures also walk and act across the plank's depth, and jumpers break up into vanishing 8-bit pixels (`tests/depth.test.js`). Runs 247 (actions: spacing, pathing, 24 new drawings, swimming removed; `tests/actions.test.js`), 248 (dialogue) and 249 (depth, dissolve) have not been run or seen in a browser (node needed approval).
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Each step up also makes residents heavier (0.15 / 0.3 / 0.5), weakens the beam's centring pull and damping, and lowers the tipping angle (18 / 16 / 14 deg), all in the `Config.ARCADE` table. Arcade's lean (`levelSeconds` 120 / 90 / 45; `stepLean` in `js/physics.js`) builds a torque from zero each round so the beam tips after that long without drops. After a tip it builds toward the other side, and it swings within ±`LEAN_CAP_FRACTION` of the tipping torque. While it runs, the crowd's pull is capped at `LEAN_CROWD_SHARE` (10%) of the tipping torque. Zen has no lean and resets to the default `Config.PHYSICS` beam and resident weight. Zen starts with six residents and keeps its slower waves and walking. Residents walk past one another and fade out when walking or jumping off.
- Residents stroll, talk in groups, pose, perform their side's actions and spar in pairs. They lean on objects, sit on books, and read notes. The director prioritizes an item use when one is overdue.
- Carried objects weigh at the carrier while on the plank. If walking off either end would exceed the balance limit, a resident can jump from a safe takeoff point. The carried item fades and is removed with the resident.
- `tests/sides_dialogue.test.js` covers `Data.pickActivity(side)`, the side split on spawn and arrival, and dialogue range and cooldowns (it mirrors the private `SPEECH_*` timings); written but not yet run.
- Three seeded five-minute game-loop tests check crowd activity, item use and carries. Single-drop tests cover leaning on the mug and light-item removal. Renderer tests cover activities, fading jumpers and starting spacing in portrait.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble (the drifting side pulses; no side name labels), status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests pass; not yet heard in a browser. No default material: an unknown one is silent.
- Music (`js/songs.js` data, `js/music.js` = `Mediocrity.Music`): looping `<audio>` stems with per-side tilt mix curves (see decisions.md) for four songs by `DJ Cipher D` (`Porch Light Glow`, `Dusty Crate Loop`, `Midnight Hangang`, `Seoul Rain`). Drums and bass thin near the Golden Mean edge on both sides and cut once crossed; melody (and Midnight Hangang's vocals) stays. Long menu lists grow the panel and shrink cards on short windows (`computeScreenLayout`). `Mediocrity.Settings` persists volumes and excluded tracks in `localStorage` (`mediocrity.settings`), and `Music.next()`/`prev()` skip excluded tracks. `Music.setPaused`/`isPaused`/`position`/`onChange` drive the jukebox.
- Jukebox bar (`js/jukebox.js`, `Mediocrity.Jukebox`, styles in `styles.css`): DOM bar pinned top-centre on every screen (own row under the top buttons below 720 px wide) with previous / play-pause / next, an elapsed-time LCD (blinks while paused) and a scrolling `N. Artist - Title` marquee. Settings shows Music/SFX volume and a `Background Tracks` row (`n/m In rotation`) that opens the `tracks` screen: one row per song (title; artist · In rotation/Off · Now playing), tap to toggle, at least one stays on.
- `tests/physics.test.js` covers torque, damping, mass tiers, zones, soft reset, playtime clock, jump arcs, and classic-script/`file://` checks on `index.html` and `js/*.js`; `goldenMeanStreak` resets on leaving the Golden Mean and in `resetWorld`.

## Broken or unfinished
- Settings volume controls use stepped buttons (automated `localStorage` persistence tests pass; browser check still open). The four-song update and its test changes have not been run (node blocked). Midnight Hangang's vocals file is much smaller than its other stems; check that it is full length and stays in sync.
- Run 272: Dusty Crate Loop now uses the `(Tighter Trim)` stems; not tested or heard. The brief said two tracks were updated, but no other new stems were found in the project.
- Crowd, not started: overachiever figure (one brisk walker to `x = ±0.92` who stands there), cleanup crew (carry off expired items).
- Playtime is not saved between sessions; Vibe Pack drawer is a later milestone (tapping the clock currently drops an item).

## Next
- Run `node --test tests/` (runs 224–226 and the actions change untested; the seeded crowd tests are the likeliest to need tuning; run 226 updated the Settings test and added a jukebox test in `tests/screens.test.js`). Check in a browser that the jukebox bar does not crowd the title heading or the game HUD in portrait. New `tests/main.test.js` checks expect a tip within ±15% of 120 / 90 / 45 s with no drops; the crowd tests there switch the lean off.
- Listen in a browser: title/menu navigation, stems in sync, fade speed, mix levels against impact sounds.
- Open `index.html` on desktop and in a narrow portrait window to check title menu, the 40 actions and their spacing, and fading carriers.
- Check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

## Watch out for
- Expired items still need to be removed. Heavier items may need counterweights before a resident can carry them away.
- Keep `world.crowd === crowd.figures`: soft reset only slides off `world.crowd`.
- The level bubble moves toward the heavy (low) side so it points at the active zone, unlike a real spirit level.
- `slackers`/`overachievers` remain as internal zone ids (`config.js`, `physics.js`, `data.js`, `hud.js`, tests); they are not shown to players.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #273 Plan: Rebalance work and play tasks so that only play tasks happen: claude_code, done
- #272 Updated two audio Tracks: claude_code, done; js/songs.js
- #254 Plan: Add at least 50 more mini conversations, ranging from mundan: claude_code, done
- #249 Follow-up: Refine Stick Figure Actions: claude_code, done; .ai/reviews/20261203-095924-claude.md, .ai/reviews/latest.md, decisions.md +3 more
- #248 Follow-up: Refine Stick Figure Actions: claude_code, done; decisions.md, js/crowd.js, notes/stick_dialogue.md +1 more
- #247 Refine Stick Figure Actions: claude_code, done; decisions.md, js/config.js, js/crowd.js +8 more
- #244 Update Audio Tracks: claude_code, done; decisions.md, js/renderer.js, js/songs.js +2 more
- #242 Plan 232, step 10: Independent review: gemini, done
