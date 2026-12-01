# Task: Update project notes

Update STATE.md and decisions.md for this change: the new hangout, pose and idle-movement behaviour, the plank object interaction, and the removal of the overachiever and slacker texts. Keep the existing style and length. Do not change code.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 200: Plan 196, step 4: Crowd interaction with plank objects (claude_code, sonnet; done)
Asked: Make crowd figures interact with objects on the plank. Read js/physics.js and js/main.js to see how the objects on the plank are stored and where their positions are. Add to js/crowd.js: a crosser or commuter on the plank hops over a small object that is in its path (a short jump arc that stays on the plank); a figure can lean on or stand next to a larger object (use the 'posing' state with a lean pose, held for a random time, then back to on-plank or idle). Wire the object list in from main.js the same way the crowd already gets its beam x values, without making crowd.js depend on physics internals. Put size thresholds and chances in js/config.js. Do not change the crossing rules or MAX_ON_PLANK.
Files changed: `STATE.md`, `js/config.js`, `js/crowd.js`, `js/main.js`, `js/renderer.js`, `tests/crowd.test.js`, `tests/main.test.js`, `tests/renderer.test.js`
Agent's report:
```
Crowd figures now hop over small items and can lean on larger ones, but **none of it has been run**: `node` needs approval in this run. I haven't seen it in a browser either.

## What changed
| File | Change |
|---|---|
| `js/crowd.js` | **Hop:** a crosser or commuter reaching a small item may jump it in a short arc that takes off and lands on the plank. **Lean:** beside a large item, a figure may switch to `posing` with the lean pose for a random time, then go back to `on-plank` or `idle`. `update()` takes the item list as plain `{ id, x, radius }`. |
| `js/main.js` | Passes the items resting on the plank into `Crowd.update`, alongside the beam tilt. Falling items are left out. |
| `js/config.js` | Added size thresholds, hop and lean chances, hop height and clearance, lean reach, pose and duration. |
| `js/renderer.js` | A few lines, outside the files you named, so the hop shows on screen. |
| `tests/crowd.test.js`, `main.test.js`, `renderer.test.js` | New tests for hopping, leaning, the wiring and drawing, including a long seeded run that checks spacing and the occupancy limit. |
| `STATE.md` | Updated status and next steps. |

## How it behaves
- **Sizes:** light items are hopped; medium and heavy ones can be leaned on. Each figure considers an item once per trip.
- **Crossing rules:** `MAX_ON_PLANK` is unchanged, and a leaning crosser still counts toward it.
- **One stop per crossing:** a lean uses up the crosser's stop, so it happens only if the crosser is already stopped there or still has a stop to make. The stop moves beside the item.
- **Stops during a hop:** if a crosser's stop falls inside a hop, it stops on landing instead.
- **Blocked landing:** a crosser doesn't hop if someone ahead is in the way, and walks through the item unless the way clears in time.

## Left open
- **Run the tests:** all six files in `tests/`, including the pose drawing tests from the last run.
- **Walkers don't hop:** you asked for crossers and commuters, so commuters who turn back at a plank end (state `walking`) walk through items. That is probably most of the figures after their first leg; including them is a small change.
- **No leaning in the game yet:** `Crowd.populateSides` still isn't called, so there are no crossers, and commuters don't lean. Only the hop will show.
- **Visual check:** items are drawn over figures and have minimum pixel sizes, so check that the hop height and lean distance look right, especially on a phone-sized screen.
```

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

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. From Milestone 2, commute waves, crowd physics, silhouette drawing, plank-side crowd (crossing, occupancy limit, jumping, hangout, poses), item hop/lean and tests are done in code; overachiever and cleanup crew are left. Side members don't appear in the game yet (`populateSides` is not called). Design choices are in `decisions.md`. All 6 suites (131 tests) last passed before the pose drawing change; pose drawing, idle movement, item hop/lean, their tests and the later gesture/pose soak, timeout and hop landing tests (end of `tests/crowd.test.js`) have not been run.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

### Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends; `leaving` stops at its end, then jumps off (`JUMP_CHANCE`) and stands on the ground, or turns back as `walking`. `update()` removes nobody. It also runs commute waves (4-7 `leaving` figures every 12-18 s from the centre, alternating ends, topping the plank up to at most `WAVE_SIZE_MAX` walkers/commuters). Soft reset slides off only figures on the plank; ground and airborne ones carry over. Tests (`node tests/crowd.test.js`) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Plank sides (plan 181 step 4): every figure has `side` (`left`/`right`/`plank`, from x against `Config.CROWD.PLANK_LEFT_X`/`PLANK_RIGHT_X`, which also set the beam ends). `STATES` adds `idle`, `crossing`, `on-plank`, `jumping`; all but `jumping` weigh when on the plank. `Crowd.populateSides` adds `SIZE_PER_SIDE` (4) idle figures per side; the game does not call it yet.
- Crossing (plan 181 step 5, `Crowd.update`): after a random wait (`CROSS_WAIT_*`) the idle member nearest the plank walks to a free spot across. No passing, so crossers keep `MIN_SPACING`: they share one direction and queue, each side can hold all 8 (`0.32` units out), and crossings take turns with commute waves. Nothing sets off while a `walking` figure exists or one not mid-crossing (commuters aside) is on the plank. If both front spots are taken, one side steps back (deadlock found by run 192). Crossers still step down to the ground past the far end.
- Plank occupancy & jumping (plan 181 steps 6-7): a crosser may stop once (`PLANK_STOP_CHANCE`, `on-plank` for `PLANK_STAY_*` seconds), then walks on or jumps
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` jumps off there or turns back (see "Staying on the plank"), `standing` holds still. `Crowd.update` and the crowd mass read…
- Plan 181: plank-side crowd, occupancy and jumping: **Side model:** `side` (`left`/`right`/`plank`) and `offBeam` follow x; the plank edges count as plank. Side members cycle through `idle`, `crossing`, `on-plank` (a stop on the way) and…
- Staying on the plank (run 194): **No removal:** `Crowd.update` never removes a figure. Only a soft reset does, and only for those on the plank.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).

## Files named in the task
- `STATE.md` (doc, 10891 bytes)

### `decisions.md`
```
# Decisions

## Milestone 2: crowd, first part (commute waves)
- **State machine:** `walking` turns around at a beam end, `leaving` jumps off there or turns back (see "Staying on the plank"), `standing` holds still. `Crowd.update` and the crowd mass readouts ignore unlisted states (physics sets `sliding` during a soft reset). Plan 181 added more states (below).
- **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- **Wave timing:** every 12-18 s, 4-7 `leaving` figures alternate directions (random first) and enter 0.2-0.5 s apart. At most one new wave per update step. The timer is held during a soft reset, which also drops the pending wave; a fresh crowd follows.
- **Wave entry point:** figures start at the beam centre. The brief (section 4) says they start at one end and cross to the other.
- **Mass model:** each figure weighs `1.0` (`SILHOUETTE_MASS`) and counts only while on the beam and not sliding. The game shares `crowd.figures` as `world.crowd`, so each is weighed once; a separate crowd passed to physics counts as total mass at its centre of mass. Tuning is open (see `STATE.md`).

## Plan 181: plank-side crowd, occupancy and jumping
- **Side model:** `side` (`left`/`right`/`plank`) and `offBeam` follow x; the plank edges count as plank. Side members cycle through `idle`, `crossing`, `on-plank` (a stop on the way) and `jumping`; a figure on the plank weighs in all of these except `jumping`.
- **No passing:** only the idle member nearest the plank sets off, all crossers head the same way at least `MIN_SPACING` apart, and crossings take turns with commute waves.
- **Occupancy limit:** at most `MAX_ON_PLANK` (4) side members, counted from setting off until they step off the far edge or jump. Commuters don't count.
- **Turns:** ready members of the crossing side queue at its edge and all set off before the turn changes; otherwise the side with the longest-waiting member goes next.
- **Jump trigger:** only when a mid-crossing stop ends, with chance `JUMP_CHANCE` (0.3), toward the nearer plank end.
- **Jump limits:** one jumper at a time, and the landing spot must exist and be clear, otherwise the member walks on. While someone is airborne nobody sets off or queues and no wave starts.
- **Landing:** a ballistic arc to `PHYSICS.GROUND_Y`; the member is then `idle` on that side with a new wait.

## Staying on the plank (run 194)
- **No removal:** `Crowd.update` never removes a figure. Only a soft reset does, and only for those on the plank.
- **Plank end:** a commuter jumps off with `JUMP_CHANCE` and stands on the ground for good; otherwise, or if it cannot jump yet, it turns back as `walking`.
- **Population:** a wave is trimmed so walkers and commuters never exceed `WAVE_SIZE_MAX`.
- **Soft reset:** figures on the ground or mid-jump stay and carry into the next crowd.

## Plan 181: item impact sounds
- **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).
- **Plank knock:** every material except `wood` also plays a short, shared 165 Hz knock.
- **Item mapping:** each tier's `material` is in `js/data.js`: light `metal` (the paperclip), medium `ceramic`, heavy `paper`.
- **Playback:** one sound per `land` event, chosen by material only (impact speed does not change it). Unknown materials are silent.
- **Start and mute:** audio unlocks on the first user gesture; muting blocks new sounds and silences ringing ones.
```

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
