# Task: Independent review

Review everything this plan built, as a reviewer who wrote none of it. Check that it works, matches what each step asked for, and has no bugs. List each problem as HIGH, MED or LOW with the file and line. Do not change any files.

The plan: In Plans #181 and #193 we discussed how the living crowd would act, as well as in the original plan.  The crowd now does walk back and forth and jump off the sides but I'm not seeing any interaction with the objects on the plank, or hanging out on one side or the other or in the middle, striking poses or doing the idle movements that have been discussed.  Also let's remove the "overachieve" and "slacker" texts.

Its steps (hub run commits):
- 1. Remove overachiever and slacker texts (agent, run 197, done)
- 2. Crowd idle poses and hangout states (agent, run 198, done)
- 3. Draw poses and idle movements (agent, run 199, done)
- 4. Crowd interaction with plank objects (agent, run 200, done)
- 5. Gestures and pose tests (agent, run 201, done)
- 6. Update project notes (agent, run 202, done)

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 201: Plan 196, step 5: Gestures and pose tests (claude_code, sonnet; done)
Asked: Write tests for the new crowd behaviour in the existing test setup (see tests/ for the current style and runner; use the project's TEST_CMD). Cover: no two figures on a side within MIN_SPACING after hangouts; MAX_ON_PLANK still holds; pose states time out back to idle; hopping over an object returns the figure to a valid plank x; figures do not get stuck in a pose forever; existing crossing tests still pass. Do not change game code unless a test exposes a real bug. If one does, fix it and say so in your report.
Files changed: `STATE.md`, `tests/crowd.test.js`
Agent's report:
````
I added 9 tests to `tests/crowd.test.js`, but **none of them have been run, and neither have the existing tests**. `node` needs an approval this run couldn't get, so I can't confirm that the crossing tests still pass.

There's also no `TEST_CMD`: the repo has no `.agent.env`. The tests use the existing `node:test` setup.

## What's covered
| Requirement | New tests |
|---|---|
| No figures within `MIN_SPACING` during or after hangouts | Seeded busy runs, at both the default jump chance and 1, checking every grounded figure at each step |
| `MAX_ON_PLANK` holds | Limits of 1, 2 and the default, checked with `getOccupancy` and by counting figures on the plank |
| Poses time out to idle | Every configured pose on both sides, a pose with no preset pose or timer, and a pose held during a hangout |
| Nothing gets stuck | Time limits on posing, holding a pose, stopping and hanging out; then, with new activity switched off, everything must finish |
| Hops land on a valid plank x | Crossers and commuters, both directions, near both ends, with the item removed mid-hop, one long time step, and several items in a row |
| Existing crossing tests | Left unchanged |

I made no game code changes. I also updated `STATE.md`.

## To check
Run these from the project folder:

```
node tests/crowd.test.js
node tests/physics.test.js
node tests/renderer.test.js
node tests/main.test.js
node tests/sound.test.js
node tests/sound_mapping.test.js
```

I checked the new tests only by reading them against `js/crowd.js`. A failure could be a mistake in a test or a real bug, especially in the long seeded runs.

## Possible bug, not fixed
From reading `js/crowd.js`, a commuter who jumps off and is left `standing` at the front of a side would stop that side from ever crossing. When both sides need to make room, idle figures could also walk through `standing` ones, because `makeRoom` ignores them.

No new test reproduces this, so I left the code alone. It needs side members, which the game doesn't add yet (`populateSides` is never called). I noted it in `STATE.md` to settle before that is switched on.
````

### Run 202: Plan 196, step 6: Update project notes (gemini; done)
Asked: Update STATE.md and decisions.md for this change: the new hangout, pose and idle-movement behaviour, the plank object interaction, and the removal of the overachiever and slacker texts. Keep the existing style and length. Do not change code.
Files changed: `STATE.md`, `decisions.md`
Agent's report:
```
Updated project notes for Plan 196 without modifying any code.

### What changed
- [decisions.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/decisions.md):
  - Updated the initial state-machine note to reference Plans 181 and 196.
  - Added **Plan 196: crowd hangouts, poses, idle movement and drift labels** covering `hanging-out` (side strolls and plank-middle gatherings), `posing` and inline poses, renderer-only `POSE_SHAPES` / seeded `IDLE_MOTION`, and removal of player-facing `The Slackers` / `The Overachievers` labels and HUD drift tags.
  - Added **Plan 196: plank object interaction** covering the plain `{ id, x, radius }` hand-off from `js/main.js`, size thresholds, hopping (`figure.lift`), and leaning (`posing` + `LEAN_POSE`).
- [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md):
  - Updated `Where things stand`, `Works`, and `Broken or unfinished` to note the removed Slacker/Overachiever drift labels alongside pose/idle drawing and plank item interaction, and distinguished the unbuilt `overachiever figure` from the removed drift label. Kept the file at 57 lines (under the 60-line limit) and left `## Recent runs` untouched.

### Left open
- None for the notes update itself; the pending test runs (all 6 suites in `tests/`) and browser visual checks remain listed under `Next` in [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md#L34-L36).
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written, with player-facing Slacker/Overachiever drift labels removed. From Milestone 2, commute waves, crowd physics, silhouette drawing (poses and idle movement), plank-side crowd (crossing, occupancy limit, jumping, hangouts, poses), plank item hop/lean and tests are done in code; overachiever figure and cleanup crew are left. Side members don't appear in the game yet (`populateSides` is not called). Design choices are in `decisions.md`. All 6 suites (131 tests) last passed before the pose drawing change; pose/idle drawing, item hop/lean and the new tests in `tests/crowd.test.js`, `main.test.js` and `renderer.test.js` have not been run.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends; `leaving` stops at its end, then jumps off (`JUMP_CHANCE`) and stands on the ground, or turns back as `walking`. `update()` removes nobody. It also runs commute waves (4-7 `leaving` figures every 12-18 s from the centre, alternating ends, topping the plank up to at most `WAVE_SIZE_MAX` walkers/commuters). Soft reset slides off only figures on the plank; ground and airborne ones carry over. Tests (`node tests/crowd.test.js`) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Plank sides (plan 181 step 4): every figure has `side` (`left`/`right`/`plank`, from x against `Config.CROWD.PLANK_LEFT_X`/`PLANK_RIGHT_X`, which also set the beam ends). `STATES` adds `idle`, `crossing`, `on-plank`, `jumping`; all but `jumping` weigh when on the plank. `Crowd.populateSides` adds `SIZE_PER_SIDE` (4) idle figures per side; the game does not call it yet.
- Crossing (plan 181 step 5, `Crowd.update`): after a random wait (`CROSS_WAIT_*`) the idle member nearest the plank walks to a free spot across. No passing, so crossers keep `MIN_SPACING`: they share one direction and queue, each side can hold all 8 (`0.32` units out), and crossings take turns with commute waves. Nothing sets off while a `walking` figure exists or one not mid-crossing (commuters aside) is on the plank. If both front spots are taken, one side steps back (deadlock found by run 192). Crossers still step down to the ground past the far end.
- Plank occupancy & jumping (plan 181 steps 6-7)
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` jumps off there or turns back (see "Staying on the plank"), `standing` holds still. `Crowd.update` and the crowd mass read…
- Plan 181: plank-side crowd, occupancy and jumping: **Side model:** `side` (`left`/`right`/`plank`) and `offBeam` follow x; the plank edges count as plank. Side members cycle through `idle`, `crossing`, `on-plank` (a stop on the way) and…
- Staying on the plank (run 194): **No removal:** `Crowd.update` never removes a figure. Only a soft reset does, and only for those on the plank.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).
- Plan 196: crowd hangouts, poses, idle movement and drift labels: **Hangouts:** `hanging-out` lets idle side members (not ready to cross) stroll to a clear spot on their side, or lets the front-most member gather within `HANGOUT_MIDDLE_RA…
- Plan 196: plank object interaction: **Decoupled input:** `js/main.js` passes resting items to `Crowd.update(crowd, dt, theta, objects)` as plain `{ id, x, radius }` in beam units (falling items excluded), so `crowd.js` stays free of phys…

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
