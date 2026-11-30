# Task: Silhouette entity and state machine

Create js/crowd.js with a Silhouette entity (x, direction, speed, mass from config, state: walking, standing, leaving, plus a per-figure random speed jitter) and an update(dt) that moves walking figures along the beam and reverses or despawns at the ends. Use an injectable RNG so tests can seed it. Export a small API for spawn, update, and reading total mass and centre-of-mass position. Do not wire it into main.js yet.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 172: Plan 171, step 1: Crowd config constants (claude_code, sonnet; done)
Asked: In js/config.js, add a crowd config block: commute wave interval 12-18 s (random per wave), wave size 4-7, casual walk speed, brisk speed (for later milestones), silhouette mass 1.0, spawn x = 0 (beam centre), and a despawn margin past the beam ends. Follow the existing config style. Do not change other constants.
Files changed: `STATE.md`, `js/config.js`
Agent's report:
```
I added the crowd config block to `js/config.js` as `CROWD`, exported as `Mediocrity.Config.CROWD`. I haven't run any code: the command to load the config and run the physics tests needed approval and was blocked.

| Constant | Value |
|---|---|
| `WAVE_INTERVAL_MIN_SEC` / `WAVE_INTERVAL_MAX_SEC` | 12 / 18 |
| `WAVE_SIZE_MIN` / `WAVE_SIZE_MAX` | 4 / 7 |
| `CASUAL_WALK_SPEED` | 0.09 |
| `BRISK_WALK_SPEED` (for later milestones) | 0.18 |
| `SILHOUETTE_MASS` | 1.0 |
| `SPAWN_X` (beam centre) | 0.0 |
| `DESPAWN_MARGIN` (past either beam end) | 0.08 |

- **My choices:** you didn't give numbers for the two speeds or the despawn margin, so tune them as you like. Speeds are in beam units per second, where the beam runs from -1 to 1. At casual speed, a figure takes about 11 s to walk from the centre to an end.
- **Shared mass:** `PHYSICS.CROWD_MASS` already existed, so it and `CROWD.SILHOUETTE_MASS` now both come from one `CROWD_MASS` variable. Its value is still 1.0, and no other constant values changed.
- **Random intervals:** the config only holds the minimum and maximum. The wave spawner will need to pick a value for each wave.

I also added one line to `STATE.md` noting that nothing reads these constants yet.

**Still open:** run `node tests/physics.test.js` to check the change.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 scaffold, seesaw physics, hand-drawn Canvas renderer, desktop/touch drop controls, starter data + minimalist HUD, and physics/`file://` tests are written. Neither the HUD nor the tests have been run yet (execution was not permitted in those runs).

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).
- Crowd tuning constants are in `Config.CROWD` (`js/config.js`); nothing reads them yet (Milestone 2).

### Written, not yet verified
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button stub (`state.muted`, `HUD.onMuteChange`, optional `Mediocrity.Audio.setMuted`).

- `tests/physics.test.js` (`node tests/physics.test.js`, no dependencies): torque, damping, mass tiers, zones, soft reset, playtime clock, and classic-script/`file://` checks on `index.html` and `js/*.js`.
- `goldenMeanStreak` now resets on leaving the Golden Mean and in `resetWorld` (it never reset before).

### Broken or unfinished
- Playtime is not saved between sessions; Vibe Pack drawer and audio are later milestones (tapping the clock currently drops an item).

### Next
- Run `node tests/physics.test.js` and fix any failures.
- Open `index.html` and check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

### Watch out for
- The level bubble moves toward the heavy (low) side so it matches the zone names, unlike a real spirit level.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

### Recent runs
- #172 Plan 171, step 1: Crowd config constants: claude_code, done; js/config.js
- #171 Plan: Integrate the 1. The Living Crowd: Tiny silhouetted figures: claude_code, done
- #170 Plan 159, step 10: Independent review: codex, done
- #169 Plan 159, step 9: Physics unit tests and file:// checks (milestone 1): claude_code, done; js/physics.js, tests/physics.test.js
- #168 Plan 159, step 8: Spirit-level indicator and minimalist HUD: claude_code, done; index.html, js/data.js, js/hud.js +1 more
- #167 Plan 159, step 7: Desktop and touch drop controls: gemini, done; index.html, js/config.js, js/input.js +1 more
- #166 Plan 159, step 6: Beam, fulcrum, and placeholder object renderer: gemini, done; index.html, js/renderer.js
- #164 Plan 159
[...rest of STATE.md cut...]

## Recent decisions
None recorded yet.

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
