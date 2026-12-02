# Task: Follow-up: Crowd Rules

They shouldn't hang out on the ground. They should hang out on the plank.  When they leave the plank they should fade away.  No one is taking any objects or interacting with the dropped objects (leaning on them, swimming in the coffee, or picking them up to remove them).  There should also be the possibility for them to do yoga, medititate in a butterfly seated position, sword fight each other, dance. stuff like that.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 206: Crowd Rules (claude_code, opus; done)
Asked: ```text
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
Files changed: `STATE.md`, `decisions.md`, `js/config.js`, `js/crowd.js`, `js/main.js`, `js/physics.js`, `js/renderer.js`, `tests/crowd.test.js`, `tests/main.test.js`, `tests/renderer.test.js`
Agent's report:
```
I've written the whole rework, but **none of it has been run**. This session's permissions blocked every `node <script>` command, there's no `TEST_CMD` set for `ak-test`, and no browser tool was available. So I couldn't run the test suites or open `index.html`, and the "done when" conditions are not met. I reviewed the code and tests by reading them, and that turned up and fixed several logic gaps, but expect some fixes on the first real run.

**What changed**
- **Commuters become residents:** commute waves are back on in `js/main.js`. Groups of 2–3 walk out from the centre whenever the scene has fewer than 10 figures, heading for the higher end if the beam is tilted. At the end each one steps down onto a free ground spot and stays, jumps down, or (20%) walks on and fades out. The game still starts with 3 residents on each end, and a soft reset no longer adds figures back; waves refill the scene.
- **Routine:** residents pick at random, with random timing, between posing (sit, lean, stretch…), strolling, talking, visiting the centre, carrying an item and looking around.
  - A talk group is 2–3 on the same side. They face each other, take turns speaking with a gesture and a small speech mark, and the others nod.
  - Centre visitors stay a while, may talk or lean on a large item, then walk to either end, sometimes jumping off.
- **Minimum rates:** a walk only starts if at least 3 others stay put. A coordinator in `js/crowd.js` keeps one group always talking, and starts a centre visit or a carry once 35 s pass without one.
- **Carrying:** one carry at a time. An item is only picked up if the beam stays below 75% of the tipping angle for the whole trip, including after it's set down. The check is repeated at pick-up.
  - While carried, the item's weight sits wherever its carrier is.
  - Set down on the ground, it weighs nothing and fades after 10 s.
  - A soft reset slides it off with its carrier.
- **Rules removed:** no-passing, one-direction, the plank limit, "plank must be empty", queues and turn-taking are all gone. Figure mass is now 0.15.
- **Narrow portrait screens:** spots on the ground are kept at least half a figure apart. Where there isn't room past the plank end, they move in under the plank's outer end instead of piling up.
- **Tests:**
  - `tests/crowd.test.js` is rewritten for the new rules.
  - `tests/main.test.js` adds three seeded 5-minute runs of the real game with items dropped in balanced pairs. They check talking, figures staying put, centre visits and carries at the required rates, plus no stuck figures and no soft resets. It also adds carry tests and updates the tests for the old refill rules.
  - `tests/renderer.test.js` covers narrow-screen spacing, talking, carrying and grounded items.

**Files:** `js/config.js`, `js/crowd.js` (rewritten), `js/physics.js`, `js/main.js`, `js/renderer.js`, `tests/crowd.test.js`, `tests/main.test.js`, `tests/renderer.test.js`, `decisions.md`, `STATE.md`.

**Delegated:** none. This was a hub run that doesn't allow commits, which `ak-delegate` needs, and `ak-test` / `ak-review` aren't set up for this repo.

**Left open**
- Run all 6 suites with `node tests/<name>.test.js`, then check `index.html` in a desktop window and a narrow portrait one. The 5-minute tests print a JSON summary on failure to help with tuning.
- With balanced pairs, light items can only be carried safely when something on the other half balances them, so carries depend on how items are laid out. The test counts "available" as "some resident could carry an item safely right now".
- Items on the plank never disappear on their own; they're only flagged as expired.
- On narrow screens, when the beam tilts steeply, its low end draws over the figures standing under it.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. Milestone 2's crowd was reworked in run 206 ("Crowd rules", see `decisions.md`): commuters walk out from the centre and stay as residents, who talk in groups, visit the plank centre, carry items off the plank, pose, stroll, jump and hop; figures may pass each other. Overachiever figure and cleanup crew are left. **Run 206 could not execute anything** (node and browser were blocked in that session): none of the 6 test suites has been run since the rework, and nothing has been seen in a browser.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Written, not yet verified (run 206: not run, not seen in a browser)
- Crowd model (`js/crowd.js`, tuned by `Config.CROWD`, injectable RNG): 3 residents per end at start; commute waves of 2-3 from the centre while fewer than `MAX_FIGURES` (10), to the higher end of a tilted beam; commuters settle on a free ground spot, jump down, or pass through and are removed. States `idle`, `strolling` (+`figure.plan`), `posing`, `talking` (+`figure.talk`), `on-plank`, `jumping`, `walking`, `leaving`, `standing`; all but `jumping` weigh on the plank. Mass 0.15.
- Resident routine and director (`ROUTINE_WEIGHTS`, `MIN_STILL` 3): pose, stroll, talk groups of 2-3 (`crowd.groups`, turn-taking speaker), centre visits (stay, maybe talk or lean, then on to either end, maybe jumping), carries; a talk group is kept going and a centre visit / carry is forced after 35 s without one.
- Carrying: safe-tilt check over the whole trip incl. after set-down (`Crowd.isCarrySafe`, `CARRY_SAFE_FRACTION` 0.75); `crowd.events` pickup/setdown applied in `js/main.js` via new `Physics.pickUpObject` / `moveCarriedObject` / `dropCarriedObject` / `setDownObject`; carried items weigh at the carrier (`state 'carried'`), set-down items go to `world.groundObjects` and fade after 10 s. Soft reset slides a carried item off with its carrier.
- Game loop (`js/main.js`): waves on; soft reset keeps the same crowd (no refill). `getPlankObjects` now passes `mass`.
- Drawing (`js/renderer.js`): ground spots at least half a figure apart (move in under the plank end on narrow portrait screens); speaker gestures with a speech mark, listeners nod; carrier holds the item overhead; `drawGroundObjects`; legs swing for `strolling`.
- Tests rewritten for the new rules: `tests/crowd.test.js` (rewritten), `tests/main.test.js` (5-minute real-game runs, seeds 1-3, balanced drop pairs: talking/still/
[...rest of STATE.md cut...]

## Recent decisions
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
