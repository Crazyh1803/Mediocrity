# Task: Follow-up: Plan 213, step 5: Arcade mode difficulty select

The arcade modes are all the same, not different at all from the zen mode.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 216: Plan 213, step 3: Title screen and back navigation (gemini; done)
Asked: Add a screen manager and an opening title menu with four buttons: Zen Mode, Arcade, Settings, Credits. Use the labels and descriptions from notes/menu_copy.md. Support mouse, touch and keyboard (arrows and Enter). Every screen except the title has a Back button that returns to the previous screen. The game loop runs only when a mode is started. Files: js/main.js, js/input.js, js/renderer.js, js/hud.js, index.html. Constraints: no new dependencies, keep the existing game logic unchanged. Done when the title screen renders and navigates to each placeholder screen and back.
Files changed: `STATE.md`, `index.html`, `js/hud.js`, `js/input.js`, `js/main.js`, `js/renderer.js`, `tests/main.test.js`, `tests/screens.test.js`
Agent's report:
```
Added the screen manager, opening title menu, Back navigation, and mode-gated game loop while keeping existing gameplay logic and `file://` classic-script compatibility unchanged.

### What changed
- **[index.html](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/index.html)**: Added `#screen-root` (`.hud-root`) for accessible menu and Back button hit targets and `data-screen="title"` on `#app`.
- **[js/main.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/main.js)**: Added the screen manager (`app.screens`, `Mediocrity.Screens`) with history stack (`go`, `back`, `canGoBack`, `getButtons`, `moveFocus`, `activateButton`, `registerScreen`, `startMode`). Opens on `'title'` with four menu items (`zen`, `arcade`, `settings`, `credits`) using labels and descriptions from [notes/menu_copy.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/notes/menu_copy.md), ensures every non-title screen has a Back button, and runs the `requestAnimationFrame` game loop only after a mode starts via `startMode()`.
- **[js/renderer.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/renderer.js)**: Added `Mediocrity.MenuCopy`, responsive `computeScreenLayout()`, and canvas rendering for the opening title screen (title wordmark + 4 hand-drawn button cards with focus/hover states) and placeholder screens (`zen`, `arcade`, `settings`, `credits`), leaving the `'game'` render path untouched.
- **[js/hud.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/hud.js)**: Managed `#screen-root` button DOM elements, hid gameplay HUD buttons outside `'game'`, painted the hand-drawn `Back` button on every non-title screen (beside the mute icon on `'game'`, top-left on menu screens), and added `hitTestMenu()` / `onScreenChange()` / `focusScreenButton()`.
- **[js/input.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/js/input.js)**: Added keyboard navigation (`ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight`, `Enter`, and `Escape` for Back), mouse/touch canvas hit-testing fallback (PointerEvent and TouchEvent), and gated gameplay drop, wheel, and `1`/`2`/`3` controls to `'game'`.
- **[tests/main.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/main.test.js)** & **[tests/screens.test.js](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/tests/screens.test.js)**: Updated `bootGame()` in `tests/main.test.js` to start a mode for game-loop tests and added `tests/screens.test.js` covering title copy, mouse/touch/keyboard navigation, Back navigation across screens, mode-gated loop start/stop, input gating, and portrait/landscape layouts.
- **[STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md)**: Updated project status to reflect the title menu, screen manager, and test pass status.

### Verification & open items
- `node --test tests/`: **151 / 151 tests passed** (including all `file://` classic-script checks and the new `tests/screens.test.js` suite).
- **Left open**: Live browser visual check (desktop and mobile portrait) and implementing the contents of the placeholder screens (`zen`, `arcade`, `settings`, `credits`) in subsequent plan steps.
```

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
