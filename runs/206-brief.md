# Task: Crowd Rules

```text
Rework the living crowd so commuters become the people who hang out. This replaces
the current crossing and hangout rules wherever they conflict.

WHAT I WANT TO SEE
1. Commuters walk out from the centre in small groups to one end of the plank, step
   onto the ground there and stay as residents. About 8-10 figures in total; new
   commuters only arrive when there is room. The game still starts with a few
   residents on each end.
2. Residents live a loose routine, in random order and with random timing:
   - hang out on the ground past an end: sit, lean, stretch, stroll, look around
   - gather in groups of 2-3 and talk: face each other, take turns gesturing and
     nodding, with a small speech mark above the speaker
   - walk to the centre of the plank, hang out or talk there for a while, then
     carry on to either end
   - pick up an object from the plank, visibly carry it to the other end, and set
     it down on the ground, where it fades after about 10 seconds
3. Not everyone does the same thing. At any moment after the first 30 seconds, at
   least one group is talking and at least 3 figures are staying put. At least one
   trip to the centre and, when an object is available, one carry happen about
   every minute. Some commuters can still just pass through or jump off.

RULES TO CHANGE
- Figures may walk past each other. Remove the no-passing, one-direction and
  "plank must be empty" restrictions, including those holding back middle
  gatherings.
- Turn commute waves back on in js/main.js. Arrivals must settle as residents, not
  turn back as endless walkers.
- Lower SILHOUETTE_MASS to about 0.15 so the crowd nudges the beam without tipping
  it.
- A carried object's weight moves with its carrier. Only pick one up if the beam
  will stay below the tipping angle for the whole trip. A soft reset drops it.
- Keep jumping, object hopping and leaning working.
- On a narrow portrait screen, figures on the ends must not pile into one blob.

DONE WHEN
- A test runs the real game setup from js/main.js for 5 simulated minutes, with
  objects dropped in balanced pairs, and checks that talking, centre visits and
  carrying actually happen at the rates above and nobody gets stuck.
- All test suites pass. Update old tests that describe the replaced rules.
- You check it in a real browser from index.html and report what you saw. If you
  can't, say so plainly instead of calling it done.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written, with player-facing Slacker/Overachiever drift labels removed. From Milestone 2, commute waves, crowd physics, silhouette drawing (poses and idle movement), plank-side crowd (crossing, occupancy limit, jumping, hangouts, poses), plank item hop/lean and tests are done in code; overachiever figure and cleanup crew are left. The game now starts with side members on both ends and commute waves off. Design choices are in `decisions.md`. All 155 tests passed in review run 203; the side-member change (`js/crowd.js`, `main.js`, `config.js`, `tests/main.test.js`) has not been run or seen in a browser.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends; `leaving` stops at its end, then jumps off (`JUMP_CHANCE`) and stands on the ground, or turns back as `walking`. `update()` removes nobody. It can also run commute waves (4-7 `leaving` figures every 12-18 s from the centre), but the game creates its crowd with `waves: false`. Soft reset slides off only figures on the plank; ground and airborne ones carry over. Tests (`node tests/crowd.test.js`) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Plank sides (plan 181 step 4): every figure has `side` (`left`/`right`/`plank`, from x against `Config.CROWD.PLANK_LEFT_X`/`PLANK_RIGHT_X`, which also set the beam ends). `STATES` adds `idle`, `crossing`, `on-plank`, `jumping`; all but `jumping` weigh when on the plank. `Crowd.populateSides` adds `SIZE_PER_SIDE` (4) idle figures per side at start/restart; after a soft reset `Crowd.refillSides` tops the crowd back up to 8.
- Crossing (plan 181 step 5, `Crowd.update`): after a random wait (`CROSS_WAIT_*`) the idle member nearest the plank walks to a free spot across. No passing, so crossers keep `MIN_SPACING`: they share one direction and queue, each side can hold all 8 (`0.32` units out), and crossings take turns with commute waves. Nothing sets off while a `walking` figure exists or one not mid-crossing (commuters aside) is on the plank. If both front spots are taken, one side steps back (deadlock found by run 192). Crossers still step down to the ground past the far end.
- Plank occupancy & jumping (plan 181 steps 6-7): a crosser may
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` jumps off there or turns back (see "Staying on the plank"), `standing` holds still. `Crowd.update` and the crowd mass read…
- Plan 181: plank-side crowd, occupancy and jumping: **Side model:** `side` (`left`/`right`/`plank`) and `offBeam` follow x; the plank edges count as plank. Side members cycle through `idle`, `crossing`, `on-plank` (a stop on the way) and…
- Staying on the plank (run 194): **No removal:** `Crowd.update` never removes a figure. Only a soft reset does, and only for those on the plank.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).
- Side members in the game (run 204): **Start and reset:** the game populates both sides at start and restart; after a soft reset `Crowd.refillSides` tops the crowd back up to `2 * SIZE_PER_SIDE`, emptier side first.
- Plan 196: crowd hangouts, poses, idle movement and drift labels: **Hangouts:** `hanging-out` lets idle side members (not ready to cross) stroll to a clear spot on their side, or lets the front-most member gather within `HANGOUT_MIDDLE_RA…
- Plan 196: plank object interaction: **Decoupled input:** `js/main.js` passes resting items to `Crowd.update(crowd, dt, theta, objects)` as plain `{ id, x, radius }` in beam units (falling items excluded), so `crowd.js` stays free of phys…

## Files named in the task
### `index.html`
```
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
  <meta name="theme-color" content="#C87A5A">
  <title>Mediocrity</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <div id="app" class="app-shell">
    <canvas id="game-canvas" aria-label="Mediocrity balance beam canvas"></canvas>
    <div id="hud-root" class="hud-root" aria-live="polite"></div>
  </div>

  <!-- Classic scripts loaded in deterministic order (file:// compatible) -->
  <script src="js/config.js"></script>
  <script src="js/data.js"></script>
  <script src="js/physics.js"></script>
  <script src="js/crowd.js"></script>
  <script src="js/renderer.js"></script>
  <script src="js/input.js"></script>
  <script src="js/hud.js"></script>
  <script src="js/sound.js"></script>
  <script src="js/main.js"></script>
</body>
</html>
```

- `js/main.js` (code, 26040 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
