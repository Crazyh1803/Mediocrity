# State
<!-- Where this project stands. Agents keep the sections above Recent runs short:
     replace stale lines, don't append. The hub writes Recent runs itself. -->

## Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. Milestone 2's crowd was reworked in run 206 ("Crowd rules", see `decisions.md`): commuters walk out from the centre and stay as residents, who talk in groups, visit the plank centre, carry items off the plank, pose, stroll, jump and hop; figures may pass each other. Overachiever figure and cleanup crew are left. **Run 206 could not execute anything** (node and browser were blocked in that session): none of the 6 test suites has been run since the rework, and nothing has been seen in a browser.

## Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

## Written, not yet verified (run 206: not run, not seen in a browser)
- Crowd model (`js/crowd.js`, tuned by `Config.CROWD`, injectable RNG): 3 residents per end at start; commute waves of 2-3 from the centre while fewer than `MAX_FIGURES` (10), to the higher end of a tilted beam; commuters settle on a free ground spot, jump down, or pass through and are removed. States `idle`, `strolling` (+`figure.plan`), `posing`, `talking` (+`figure.talk`), `on-plank`, `jumping`, `walking`, `leaving`, `standing`; all but `jumping` weigh on the plank. Mass 0.15.
- Resident routine and director (`ROUTINE_WEIGHTS`, `MIN_STILL` 3): pose, stroll, talk groups of 2-3 (`crowd.groups`, turn-taking speaker), centre visits (stay, maybe talk or lean, then on to either end, maybe jumping), carries; a talk group is kept going and a centre visit / carry is forced after 35 s without one.
- Carrying: safe-tilt check over the whole trip incl. after set-down (`Crowd.isCarrySafe`, `CARRY_SAFE_FRACTION` 0.75); `crowd.events` pickup/setdown applied in `js/main.js` via new `Physics.pickUpObject` / `moveCarriedObject` / `dropCarriedObject` / `setDownObject`; carried items weigh at the carrier (`state 'carried'`), set-down items go to `world.groundObjects` and fade after 10 s. Soft reset slides a carried item off with its carrier.
- Game loop (`js/main.js`): waves on; soft reset keeps the same crowd (no refill). `getPlankObjects` now passes `mass`.
- Drawing (`js/renderer.js`): ground spots at least half a figure apart (move in under the plank end on narrow portrait screens); speaker gestures with a speech mark, listeners nod; carrier holds the item overhead; `drawGroundObjects`; legs swing for `strolling`.
- Tests rewritten for the new rules: `tests/crowd.test.js` (rewritten), `tests/main.test.js` (5-minute real-game runs, seeds 1-3, balanced drop pairs: talking/still/centre/carry rates, no stuck figures, no soft reset; carry wiring), `tests/renderer.test.js` (narrow spots, talk, carry, ground items).
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble (the drifting side pulses; no side name labels), status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button (`state.muted`, `HUD.onMuteChange`, calls `Mediocrity.Audio.setMuted`).
- Impact sounds (`js/sound.js`, `Mediocrity.Audio`): WebAudio synth, 11 materials from `notes/impact_sounds.md`; each tier's `material` is in `js/data.js` (metal, ceramic, paper). `js/main.js` plays one per `land` event; AudioContext starts on the first user gesture; start muted with `Config.AUDIO.MUTED`. Tests pass; not yet heard in a browser. No default material: an unknown one is silent.
- `tests/physics.test.js` covers torque, damping, mass tiers, zones, soft reset, playtime clock, jump arcs, and classic-script/`file://` checks on `index.html` and `js/*.js`; `goldenMeanStreak` resets on leaving the Golden Mean and in `resetWorld`.

## Broken or unfinished
- Crowd, not started: overachiever figure (one brisk walker to `x = ±0.92` who stands there), cleanup crew (carry off expired items).
- Playtime is not saved between sessions; Vibe Pack drawer and audio beyond impact sounds are later milestones (tapping the clock currently drops an item).

## Next
- Run all 6 suites (`node tests/<name>.test.js`); the run 206 code and tests were written blind, so expect fixes. The 5-minute tests in `tests/main.test.js` print a JSON summary on failure; tune `Config.CROWD` (`CENTRE_MAX_GAP_SEC`, `CARRY_MAX_GAP_SEC`, `ROUTINE_WEIGHTS`, `CARRY_SAFE_FRACTION`) from that.
- Open `index.html` (desktop and a narrow portrait window) and check: talk groups and speech marks, centre visits, carried items overhead and fading on the ground, no blob of figures at the ends on a phone.
- Check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

## Watch out for
- Items on the plank never leave by themselves (`expired` is only a flag), and carries only happen when safe, so a carry moves the beam's balance; light items can be carried only with a counterweight on the other half.
- Keep `world.crowd === crowd.figures`: soft reset only slides off `world.crowd`.
- On narrow portrait screens ground spots sit partly under the plank end; at a steep tilt the low end draws over those figures.
- The level bubble moves toward the heavy (low) side so it points at the active zone, unlike a real spirit level.
- `slackers`/`overachievers` remain as internal zone ids (`config.js`, `physics.js`, `data.js`, `hud.js`, tests); they are not shown to players.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

## Recent runs
- #206 Crowd Rules: claude_code, done; decisions.md, js/config.js, js/crowd.js +6 more
- #205 Follow-up: Living Crowd Question: claude_code, done
- #204 Living Crowd Question: claude_code, done; decisions.md, js/config.js, js/crowd.js +2 more
- #203 Plan 196, step 7: Independent review: codex, done
- #202 Plan 196, step 6: Update project notes: gemini, done; decisions.md
- #201 Plan 196, step 5: Gestures and pose tests: claude_code, done; tests/crowd.test.js
- #200 Plan 196, step 4: Crowd interaction with plank objects: claude_code, done; js/config.js, js/crowd.js, js/main.js +4 more
- #199 Plan 196, step 3: Draw poses and idle movements: claude_code, done; js/config.js, js/renderer.js, tests/renderer.test.js
