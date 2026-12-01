# Task: Independent review

Review everything this plan built, as a reviewer who wrote none of it. Check that it works, matches what each step asked for, and has no bugs. List each problem as HIGH, MED or LOW with the file and line. Do not change any files.

The plan: the living crowd should inhabit both sides of the plank, occupy it and move in between the two.  some can jump off the side, some stay. This was supposed to be fixed in the last plan.  They are just walking off the side and disappearing, and only on one side.

Its steps (hub run commits):
- 1. Keep crowd on both sides of the plank (agent, run 194, done)

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 194: Plan 193, step 1: Keep crowd on both sides of the plank (claude_code, sonnet; done)
Asked: Fix the living crowd so it stays on the plank and never walks off either side. Some members may jump off the side, but only deliberately, and they must land and stay in the playable area. Walkers that reach a plank edge should turn back, jump, or stop, depending on their behaviour. None should silently vanish. The crowd must be able to occupy both sides of the plank and move between them. Look at js/crowd.js and js/physics.js first, since the earlier fix apparently did not cover the edge case on the other side. Find the cause of the one-sided disappearance and fix it at the source, not by hiding the sprites. Constraints: keep the diff minimal, don't change unrelated systems or the save format, add no new dependencies. Done when: the project's tests pass, and a new test or headless check shows agents walking to both edges without leaving the plank, with an explicit jump-off case that lands on the ground and remains in the scene. Report what caused the one-sided loss and how it is verified.
Files changed: `STATE.md`, `decisions.md`, `js/config.js`, `js/crowd.js`, `js/main.js`, `js/physics.js`, `tests/crowd.test.js`, `tests/main.test.js`
Agent's report:
````
The one-sided disappearance is fixed in code, but **I haven't run any tests**: every `node` command needed approval that wasn't available. "Tests pass" is therefore unverified.

## Cause
I found no left/right bug in `js/physics.js` or the plank-end code. The loss came from these:
1. **Deliberate deletion:** `Crowd.update` removed commuters (`leaving`) once they walked past either end.
2. **One side at a time:** `queueWave` gave a whole wave the same direction, so everyone left by the same end.
3. **The earlier fix never ran:** nothing calls `populateSides`, so the game only ever had those commuters.

A one-way wave should also tip the beam before arriving (my estimate), causing a soft reset that slides everyone off that same side.

## What changed
- **Plank ends (`js/crowd.js`):** nobody is removed. A commuter stops at the edge, then either jumps (30% chance) and stays standing on the ground, or turns back. It also turns back if someone is already in the air or there's no landing room. Walkers still turn back.
- **Waves (`js/crowd.js`):** members alternate between the two ends. Waves only top the plank up to 7 walkers and commuters.
- **Soft reset (`js/physics.js`, `js/main.js`):** only figures on the plank slide off. Figures on the ground stay, and jumps in progress still land.
- **Crossing deadlock (`js/crowd.js`):** the run 192 review found one test failing because both sides could block each other. One side now steps back to make room.
- **Notes:** I updated comments in `js/config.js`, plus `STATE.md` and `decisions.md`.

## Tests
These are written and checked only by reading through the code:

| Check | File |
|---|---|
| Walkers and commuters reach both edges without passing them | `tests/crowd.test.js` |
| Jump off each edge, land on the ground, still there 2 minutes later | `tests/crowd.test.js` |
| Long seeded runs: nobody vanishes, both ends get visited | `tests/crowd.test.js` |
| Soft reset keeps grounded and airborne figures | `tests/main.test.js` |
| Blocked sides start crossing again | `tests/crowd.test.js` |

I also removed or rewrote tests that expected commuters to disappear or share one direction. The long crossing and jump runs now switch waves off, because walkers who stay aboard block crossings.

To verify, run:
```
node --test tests/crowd.test.js tests/physics.test.js tests/renderer.test.js tests/main.test.js tests/sound.test.js tests/sound_mapping.test.js
```
Then open `index.html` and watch a few waves.

## Left open
- **Meaning of "both sides":** I took it as both halves of the plank, with the ground reached only by jumping. Figures that jump never climb back.
- **Old side-to-side crossing:** it's still switched off in the game, and its crossers walk off the far end. If you want ground crowds crossing back and forth, that needs a decision on how they get on and off.
- **Tipping:** walkers now stay aboard at weight 1.0 each, so they can drift out of balance and trigger a soft reset, which still removes those on the plank. Lowering the weight (around 0.2) would reduce this; I left it because it's a tuning choice and a test fixes it at 1.0.
````

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. From Milestone 2, commute waves, crowd physics, silhouette drawing and tests are done in code; overachiever, object interaction, cleanup crew and random gestures are left. Plan 181 added item impact sounds and the plank-side crowd (crossing, occupancy limit, jumping); side members don't appear in the game yet (`populateSides` is not called). Design choices are in `decisions.md`. The HUD has not been checked yet; see Next for test status.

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
- Plank occupancy (plan 181 step 6): a crosser may stop once (`PLANK_STOP_CHANCE`, `on-plank` for `PLANK_STAY_*` seconds); those behind wait. At most `MAX_ON_PLANK` (4) side members are on or heading onto the plank (`Crowd.getOccupancy`); commuters don't count. Ready members of the cross
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` jumps off there or turns back (see "Staying on the plank"), `standing` holds still. `Crowd.update` and the crowd mass read…
- Plan 181: plank-side crowd, occupancy and jumping: **Side model:** `side` (`left`/`right`/`plank`) and `offBeam` follow x; the plank edges count as plank. Side members cycle through `idle`, `crossing`, `on-plank` (a stop on the way) and…
- Staying on the plank (run 194): **No removal:** `Crowd.update` never removes a figure. Only a soft reset does, and only for those on the plank.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
