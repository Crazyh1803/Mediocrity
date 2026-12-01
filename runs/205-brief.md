# Task: Follow-up: Living Crowd Question

So how do I fix it? I think the ones that hang out could come from the commuters.  like they walk to one side, hang out, do stuff, maybe walk to the center, hang out, then take an object off to the other side.  Not that every single figure should do this exactly but I think at least several should, or at least some just hanging out and talking.  What prompt do I give to make this reality?

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 204: Living Crowd Question (claude_code, sonnet; done)
Asked: Why aren't the living crowd hanging out on either end of the plank and doing some of hte idle poses like I have asked?  they walk back and forth and jump off but thats it.
Files changed: `STATE.md`, `decisions.md`, `js/config.js`, `js/crowd.js`, `js/main.js`, `tests/main.test.js`
Agent's report:
````
The living crowd never appeared because the game didn't create it. All you were seeing were the commuter waves, which only walk, turn back or jump. The fix is in the code, but **I haven't run it or seen it in a browser**: running the tests needed an approval I didn't get.

## Why it happened
- **Missing members:** the hangouts and idle poses belong to the figures that live on the two ends. The function that creates them, `populateSides`, was never called. The last review (run 203) flagged this, and it wasn't fixed.
- **Blockers:** adding them alone wouldn't have been enough. Commuters who turned back stayed on the plank for good, which stopped anyone crossing or gathering in the middle.

## What changed
- **Both ends occupied (`js/main.js`):** the game now starts with 4 figures standing on the ground just past each end of the plank. They stroll, pose, cross over and sometimes jump off.
- **After a tip-over (`js/crowd.js`):** figures that slide off are replaced, bringing the crowd back to 8. New ones appear on the ends without walking in.
- **Commuter waves are off:** the groups of 4–7 that walked out from the centre no longer appear. Figures crossing from end to end are now the only walking traffic.
- **More time to hang out (`js/config.js`):** the longest wait before crossing went from 30 to 60 seconds. Poses now last 3–8 seconds instead of 1.5–4.5.
- **Tests and notes:** I updated `tests/main.test.js` for the new behaviour, plus `STATE.md` and `decisions.md`.

## To check
1. Run the tests from the project folder:
   ```
   node --test tests/crowd.test.js tests/physics.test.js tests/renderer.test.js tests/main.test.js tests/sound.test.js tests/sound_mapping.test.js
   ```
2. Open `index.html` and watch for a minute or two. Poses and short strolls should show up first, then crossings. Gatherings in the middle will be less frequent because they need a clear plank.

## Still open
- **Phones in portrait:** there's little room past the plank ends, so the end figures will bunch up and overlap.
- **Tipping:** each figure weighs 1.0, so two or three crossing close together can tip the beam and reset it. If that happens too often, lowering `SILHOUETTE_MASS` to about 0.2 is the next step. It changes game balance and an existing test expects 1.0, so I left it.
- **Gliding:** figures shuffling up to queue or stepping back slide without moving their legs.
- **Your call:**
  - If you want the commuter waves back, they need to join an end when they finish walking, which is a separate change.
  - If by "either end of the plank" you meant standing on the wood near the tips, tell me. That would also affect the balance.
````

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

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
