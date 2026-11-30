# Task: Crowd mass in physics

In js/physics.js, add the crowd's total mass and its x position to the centre-of-gravity and torque calculation, so silhouettes shift the balance as they walk. Keep the existing player-object logic and its API unchanged; pass the crowd in as an optional argument so existing tests still pass.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 173: Plan 171, step 2: Silhouette entity and state machine (claude_code, sonnet; done)
Asked: Create js/crowd.js with a Silhouette entity (x, direction, speed, mass from config, state: walking, standing, leaving, plus a per-figure random speed jitter) and an update(dt) that moves walking figures along the beam and reverses or despawns at the ends. Use an injectable RNG so tests can seed it. Export a small API for spawn, update, and reading total mass and centre-of-mass position. Do not wire it into main.js yet.
Files changed: `STATE.md`, `index.html`, `js/config.js`, `js/crowd.js`, `tests/crowd.test.js`
Agent's report:
```
I created `js/crowd.js` with the silhouette entity and its state machine, but **I haven't run any tests or code**. `node` needed approval in both Git Bash and PowerShell.

**API (`Mediocrity.Crowd`)**

| Call | What it does |
|---|---|
| `createCrowd({ rng })` | Creates an empty crowd; `rng` defaults to `Math.random` |
| `spawn(crowd, { x, direction, speed, state })` | Adds a figure; all options are optional |
| `update(crowd, dt)` | Moves walking and leaving figures |
| `getTotalMass(crowd)` | Total mass on the beam |
| `getCenterOfMass(crowd)` | Beam x position of the centre of mass, or 0 if nothing is on the beam |

**Behaviour I chose** (the task didn't specify these):
- **Beam ends:** `walking` figures turn around. `leaving` figures keep moving and are removed once past the despawn margin. `standing` figures don't move.
- **Off the beam:** figures past either end carry no weight, matching how the physics code treats them.
- **Soft reset:** `update` ignores figures that `physics.js` has set to `sliding`.
- **Defaults:** figures spawn at the beam centre, walking at casual speed, in a random direction.
- **Speed:** actual pace is `speed * speedJitter`, so you can change the base speed later and each figure keeps its variation.

**Other files changed**
- `js/config.js`: added `CROWD.SPEED_JITTER: 0.15` (±15%), a starting value you can tune.
- `index.html`: added the `crowd.js` script tag, because an existing test requires every file in `js/` to be loaded. `main.js` is unchanged.
- `tests/crowd.test.js`: new tests with a seeded RNG.
- `STATE.md`: updated.

**Still open**
- Run `node tests/crowd.test.js` and `node tests/physics.test.js`.
- No independent code review was run.
- The wiring step still needs to call `update` and connect `crowd.figures` to the physics world's `crowd` list, so the figures affect the beam and get drawn.
```

### Run 174: Plan 171, step 3: Commute wave spawner (claude_code, sonnet; done)
Asked: In js/crowd.js, add a commute-wave timer that spawns 4-7 silhouettes at the beam centre every 12-18 s, all walking toward one randomly chosen end at a steady casual pace. Stagger spawns by a few tenths of a second per figure and jitter per-figure speed so the group reads as an organic wave, not a line. Silhouettes leaving the beam are removed.
Files changed: `STATE.md`, `js/config.js`, `js/crowd.js`, `tests/crowd.test.js`
Agent's report:
```
I added commute waves to `js/crowd.js`. **I haven't run any code**: the test command needed approval and was blocked, so both the new and existing tests are unverified.

**How it works** (driven by `Crowd.update(crowd, dt)`):
- **Timing:** every 12–18 s, picked at random, 4–7 figures head toward one randomly chosen end. The first wave comes after one full interval, not at startup.
- **Stagger:** the first figure appears at the beam centre immediately, and each later one follows 0.2–0.5 s after the one before.
- **Pace:** everyone uses the casual walk speed with the existing ±15% per-figure jitter, so faster walkers can overtake slower ones.
- **Removal:** commuters spawn as `leaving`, so they stop adding weight once past a beam end and are removed 0.08 units beyond it.
- **Long frames:** a single very long `dt` starts at most one new wave.

**Files changed**
- `js/crowd.js`: the wave timer and spawn queue.
- `js/config.js`: added `WAVE_STAGGER_MIN_SEC: 0.2` and `WAVE_STAGGER_MAX_SEC: 0.5`, which you can tune.
- `tests/crowd.test.js`: three new tests for wave schedule and stagger, removal, and long frames.
- `STATE.md`: updated the crowd entry.

**Still open**
- Run `node tests/crowd.test.js` and `node tests/physics.test.js`.
- The crowd still isn't wired into `main.js`, so waves don't appear in the game yet.
- **Soft reset:** when wiring it in, decide how waves behave during a soft reset. As written, calling `update` during one would keep adding walkers while the others slide off, so pause it or clear `crowd.pending` and skip updates until the reset ends.
- No independent code review was run.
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
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

### Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends, `leaving` despawns past the margin. `update()` also runs commute waves (4-7 `leaving` figures every 12-18 s, from the centre toward one end, staggered 0.2-0.5 s). Loaded by `index.html` but not wired into `main.js`. Tests: `node tests/crowd.test.js`.
- HUD (`js/hud.js`, painted on canvas with transparent buttons in `#hud-root`): spirit-level bar with spring bubble, drift tags and status whispers, 3-icon weight dock, `HH:MM:SS PLAYED` + lock + progress bar, mute button stub (`state.muted`, `HUD.onMuteChange`, optional `Mediocrity.Audio.setMuted`).

- `tests/physics.test.js` (`node tests/physics.test.js`, no dependencies): torque, damping, mass tiers, zones, soft reset, playtime clock, and classic-script/`file://` checks on `index.html` and `js/*.js`.
- `goldenMeanStreak` now resets on leaving the Golden Mean and in `resetWorld` (it never reset before).

### Broken or unfinished
- Playtime is not saved between sessions; Vibe Pack drawer and audio are later milestones (tapping the clock currently drops an item).

### Next
- Run `node tests/physics.test.js` and `node tests/crowd.test.js`; fix any failures.
- Open `index.html` and check the HUD on desktop and a phone-sized window; run `node .hud-check/check.js` (temporary, git-ignored), then delete `.hud-check/`.

### Watch out for
- The level bubble moves toward the heavy (low) side so it matches the zone names, unlike a real spirit level.
- Keep all scripts classic global-namespace (`window.Mediocrity` / `globalThis.Mediocrity`) with no `type="module"`, no `import`/`export`, no `fetch()`, and no `img.crossOrigin` so `file://` double-click launch stays clean.

### Recent runs
- #174 Plan 171, step 3: Commute wave spawner: claude_code, done; js/config.js, js/crowd.js, tests/crowd.test.js
- #173 Plan 171, step 2: Silhouette entity and state machine: claude_code, done; index.html, js/config.js, js/crowd.js +1 more
- #172 Plan 171, step 1: Crowd config constants: claude_code, done; js/config.js
- #171 Plan: Integrate the 1. The Living Crowd: Tiny
[...rest of STATE.md cut...]

## Recent decisions
None recorded yet.

## Files named in the task
- `js/physics.js` (code, 27741 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
