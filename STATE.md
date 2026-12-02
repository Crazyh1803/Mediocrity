# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. Milestone 2's crowd lives on the plank, uses and removes items, and fades when leaving. The first song (Porch Light Glow, 3 stems) plays and fades its stems with the beam tilt. The six earlier automated suites passed, including seeded five-minute game-loop runs; the new `tests/music.test.js` and the re-run after the music change have not been run yet. Desktop and portrait browser checks remain unverified because Edge access was blocked.

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

## Crowd and HUD
- Six residents start on the plank. Waves from the centre fill open spots up to ten figures. Residents walk past one another and fade out when walking or jumping off.
- Residents stroll, talk in groups, pose, flow through yoga, sit in a butterfly pose to meditate, dance, and spar in pairs. They lean on objects, swim in mugs, sit on books, and read notes. The director prioritizes an item use when one is overdue.
- Carried objects weigh at the carrier while on the plank. If walking off either end would exceed the balance limit, a resident can jump from a safe takeoff point. The carried item fades and is removed with the resident.
- Three seeded five-minute game-loop tests check crowd activity, item use and carries. Single-drop tests cover coffee use and light-item removal. Renderer tests cover activities, fading jumpers and starting spacing in portrait.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble (the drifting side pulses; no side name labels), status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests pass; not yet heard in a browser. No default material: an unknown one is silent.
- Music (`js/songs.js` data, `js/music.js` = `Mediocrity.Music`): looping `<audio>` stems with per-side tilt mix curves (see decisions.md). Porch Light Glow thins the drums and bass together near the Golden Mean edge on either side and cuts both completely once the edge is crossed; the melody always plays. Mute pauses it. User approved the run-211 drop-out behaviour; the run-212 mix (both stems on both sides) and `tests/music.test.js` have not been run (node was blocked).
- `tests/physics.test.js` covers torque, damping, mass tiers, zones, soft reset, playtime clock, jump arcs, and classic-script/`file://` checks on `index.html` and `js/*.js`; `goldenMeanStreak` resets on leaving the Golden Mean and in `resetWorld`.

## Broken or unfinished
- Crowd, not started: overachiever figure (one brisk walker to `x = ±0.92` who stands there), cleanup crew (carry off expired items).
- Playtime is not saved between sessions; Vibe Pack drawer and a song picker (only `Config.AUDIO.MUSIC_SONG` for now) are later milestones (tapping the clock currently drops an item).

## Next
- Run `node --test tests/` (blocked by permissions in run 210) and listen in a browser: stems in sync, fade speed, mix levels against impact sounds.
- Open `index.html` on desktop and in a narrow portrait window to check poses, coffee swimmers, fading carriers and crowd spacing.
- Check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

## Watch out for
- Expired items still need to be removed. Heavier items may need counterweights before a resident can carry them away.
- Keep `world.crowd === crowd.figures`: soft reset only slides off `world.crowd`.
- The level bubble moves toward the heavy (low) side so it points at the active zone, unlike a real spirit level.
- `slackers`/`overachievers` remain as internal zone ids (`config.js`, `physics.js`, `data.js`, `hud.js`, tests); they are not shown to players.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #214 Plan 213, step 1: Menu copy draft: ollama, done; notes/menu_copy.md
- #213 Plan: Add an opening screen menu and the features behind each choi: claude_code, done
- #212 Follow-up: First song introduction: claude_code, done; decisions.md, js/songs.js, tests/music.test.js
- #211 Follow-up: First song introduction: claude_code, done; decisions.md, js/config.js, js/music.js +2 more
- #210 First song introduction: claude_code, done; decisions.md, index.html, js/config.js +5 more
- #208 Follow-up: Crowd Rules: codex, done; js/config.js, js/crowd.js, js/main.js +2 more
- #207 Follow-up: Crowd Rules: claude_code, failed; js/config.js, js/crowd.js, js/main.js +3 more
- #206 Crowd Rules: claude_code, done; decisions.md, js/config.js, js/crowd.js +6 more
