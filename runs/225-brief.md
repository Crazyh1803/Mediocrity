# Task: Follow-up: Plan 213, step 5: Arcade mode difficulty select

The measure for each play difficulty should be based on how long the board stays level without player intervention.  Easy - 2 min, Medium - 1:30 min, Hard 0:45 seconds

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 217: Plan 213, step 4: Zen Mode with theme select (claude_code, sonnet; done)
Asked: After Zen Mode is chosen, show a theme screen with the one existing theme (plus Back), then start the game in Zen mode. Zen is very hard to lose: no fail state, slower and fewer commuters, the stick-figure crowd just goes about its day, and minor tweaks are easy to adjust in js/config.js. Files: js/main.js, js/config.js, js/data.js, js/crowd.js, js/physics.js. Constraints: keep Arcade behavior unchanged. Done when Zen Mode starts from title, theme, game, and never ends in failure.
Files changed: `js/config.js`, `js/crowd.js`, `js/main.js`, `js/physics.js`, `tests/screens.test.js`
Agent's report:
```
I couldn't run the tests: every attempt to run `node --test` needs approval that this session can't give. I also haven't added the Zen test, because the bash heredoc that appends it was blocked too.

**Changes (all untested):**
- **`js/config.js`:** new `Config.ZEN` block with the theme list, `NO_FAIL`, `MAX_TILT_FRACTION`, `WAVE_INTERVAL_SCALE` (2.5), `WAVE_SIZE_MAX` (2), `MAX_FIGURES` (8) and `SPEED_SCALE` (0.6).
- **`js/physics.js`:** when `world.noFail` is set, the beam is clamped to 90% of the tipping angle and never triggers a soft reset. Arcade is unchanged, since the flag is only set for Zen.
- **`js/crowd.js`:** `createCrowd` takes an optional `tuning` object that slows walking and makes waves smaller and less frequent. Without it, behaviour is as before.
- **`js/main.js`:** the Zen screen now shows one button per theme (Everyday Desk) plus Back. Choosing it calls `startMode('zen')`, which sets `noFail`, rebuilds the crowd with the Zen tuning and starts the game. Starting any other mode clears `noFail`.
- **`tests/screens.test.js`:** the keyboard test needed ArrowDown before Enter, because the first button on the Zen screen is now the theme rather than Back. That edit is made.

`js/data.js` is untouched. The crowd already just goes about its day, and I didn't change its activities.

**Still to do:** run `node --test tests/`, add a Zen test (the theme screen lists the theme plus Back, the game starts, and `softResetCount` stays 0 when `omega` is pushed hard), and check it in a browser. I didn't update `STATE.md`.
```

### Run 218: Plan 213, step 5: Arcade mode difficulty select (codex; done)
Asked: After Arcade is chosen, show Easy, Medium and Hard options (plus Back) using the copy in notes/menu_copy.md. Each step up adds more commuters and increases the attention needed, using the existing fail rules. Put the commuter counts and pacing in js/config.js or js/data.js as one table. Files: js/main.js, js/config.js, js/data.js, js/crowd.js. Constraints: keep Zen behavior unchanged. Done when each difficulty starts with its configured commuter count.
Files changed: `.ai/plans/arcade-difficulty.md`, `STATE.md`, `js/config.js`, `js/crowd.js`, `js/main.js`, `tests/screens.test.js`
Agent's report:
```
Arcade now offers Easy, Medium, Hard, and Back using the supplied menu copy. Easy starts with **4** commuters, Medium with **6**, and Hard with **8**. Each step increases crowd size and pace. Arcade still uses the existing soft-reset rules, and Zen keeps its no-fail behavior.

Changed `js/main.js`, `js/config.js`, and `js/crowd.js`. The difficulty settings are in one table in `js/config.js`. Updated `tests/screens.test.js` and `STATE.md`.

**Verification:** All 152 tests passed, including starts from the Arcade menu at each difficulty. Claude approved the change through `ak-review`. Live browser checks remain open, and the sandbox blocked feature-branch creation.
```

### Run 224: Follow-up: Plan 213, step 5: Arcade mode difficulty select (claude_code, opus; done)
Asked: The arcade modes are all the same, not different at all from the zen mode.
Files changed: `STATE.md`, `js/config.js`, `js/crowd.js`, `js/main.js`, `tests/screens.test.js`
Agent's report:
```
I've made Easy, Medium and Hard change how the beam behaves, so they should now feel different from each other and from Zen. I couldn't run the tests: every attempt to run `node --test` needed approval that this session couldn't give. The change has not been run or checked in a browser.

**Why they all felt the same:** difficulty only changed the number of commuters and how fast they arrive and walk. Each commuter weighs 0.15, while the items you drop weigh 1.5 to 6.5, so the beam barely felt the crowd. Nothing else about the beam changed with difficulty. Every mode, Zen included, played with the same physics. The only difference was that Arcade can tip over.

**What changed:** the difficulty table in `js/config.js` now has four beam settings as well as the crowd ones:

| | Easy | Medium | Hard |
|---|---|---|---|
| Commuter weight | 0.15 | 0.3 | 0.5 |
| Pull back to level | 6.0 | 4.8 | 4.0 |
| Damping (lower swings more) | 14 | 11 | 8.5 |
| Tips over at | 18° | 16° | 14° |

So on harder settings the crowd moves the beam itself, the beam drifts and swings more, and it tips sooner. Easy now has a steadier beam than Zen, though Zen still can't be lost. Zen goes back to the default physics when you start it, even after playing Arcade.

- **`js/main.js`:** applies the chosen difficulty's beam settings when an Arcade game starts.
- **`js/crowd.js`:** commuters get the difficulty's weight. The check that stops commuters from tipping the beam while carrying an item now uses the difficulty's settings.
- **`tests/screens.test.js`:** checks the new values, that each difficulty applies them, and that Zen resets them.
- **`STATE.md`:** describes the new difficulty settings and says this change hasn't been tested yet.

**Still to do:**
- **Run the tests:** run `node --test tests/`. The riskiest test is the five-minute crowd run in `tests/main.test.js`, which expects no tip-overs with no player input. It starts Arcade without choosing a difficulty, so it now plays on Medium, where commuters weigh twice as much and the beam tips at 16° instead of 18°. If it fails, lighten Medium's commuter weight in the table rather than loosening the test.
- **Play-test in a browser:** check that Hard is challenging but not unfair, since the crowd can now tip the beam on its own if you don't counter it. All the numbers are in that one table if they need adjusting.
- **Menu text:** the descriptions are still "Simple / Balanced / Challenging gameplay" from `notes/menu_copy.md`. I left them as they are.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty now also changes the beam (resident weight, centring, damping, tipping angle); that change and its tests have not been run yet. The last full run passed 163 tests (`node --test tests/`), covering screen navigation/Back, Easy/Medium/Hard commuter tuning, Zen no-fail, Settings `localStorage` persistence, track rotation, and both registered songs (`Porch Light Glow`, `Dusty Crate Loop`). Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Each step up also makes residents heavier (0.15 / 0.3 / 0.5), weakens the beam's centring pull and damping, and lowers the tipping angle (18 / 16 / 14 deg), all in the `Config.ARCADE` table. Zen resets to the default `Config.PHYSICS` beam and resident weight. Zen starts with six residents and keeps its slower waves and walking. Residents walk past one another and fade out when walking or jumping off.
- Residents stroll, talk in groups, pose, flow through yoga, sit in a butterfly pose to meditate, dance, and spar in pairs. They lean on objects, swim in mugs, sit on books, and read notes. The director prioritizes an item use when one is overdue.
- Carried objects weigh at the carrier while on the plank. If walking off either end would exceed the balance limit, a resident can jump from a safe takeoff point. The carried item fades and is removed with the resident.
- Three seeded five-minute game-loop tests check crowd activity, item use and carries. Single-drop tests cover coffee use and light-item removal. Renderer tests cover activities, fading jumpers and starting spacing in portrai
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

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
