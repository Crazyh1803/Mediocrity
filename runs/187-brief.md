# Task: Plank occupancy and spacing

In js/crowd.js, a member on the plank stands on the wood surface, keeps a minimum spacing from other members, and stays there until it leaves. Limit how many can be on the plank at once, with the limit in config.js. Members waiting to cross queue at the edge. Make sure no member is stuck when the plank is full.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 185: Plan 181, step 4: Plank sides and crowd side model (claude_code, sonnet; done)
Asked: Read js/crowd.js, js/physics.js, js/config.js and js/renderer.js. Give each crowd member a side (left of plank, right of plank, or on plank) and a state (idle, walking, crossing, on-plank, jumping). Put the plank's left and right edge positions and the crowd size per side in js/config.js. Keep the existing crowd behaviour working. Do not add new dependencies.
Files changed: `STATE.md`, `js/config.js`, `js/crowd.js`, `js/physics.js`, `tests/crowd.test.js`
Agent's report:
```
Each crowd member now has a side and one of the new states, but the game doesn't place anyone on the left or right sides yet. **I couldn't run the tests** because `node` needed approval, so I only checked the changes by reading the code.

**What changed**

| File | Change |
|---|---|
| `js/config.js` | Added `CROWD.PLANK_LEFT_X` (-1.0), `CROWD.PLANK_RIGHT_X` (1.0) and `CROWD.SIZE_PER_SIDE` (4). The beam ends now use the same two edge values, so they can't drift apart. |
| `js/crowd.js` | Every member has a `side` (`left`, `right` or `plank`), updated as it moves. The plank edges count as on the plank. |
| `js/crowd.js` | Added the states `idle`, `crossing`, `on-plank` and `jumping`; `walking` already existed. |
| `js/crowd.js` | Added `getSide(x)` and `populateSides(crowd)`, which places idle members on both sides, facing the plank. |
| `js/physics.js` | A `jumping` member puts no weight on the beam. |
| `tests/crowd.test.js` | Added four tests for sides, side changes, populating and weight. |
| `STATE.md` | Recorded the model and what needs doing before it's used in the game. |

**How existing behaviour is kept**
- `standing` and `leaving` stay as they were, so commute waves and turning around at the beam ends should work as before.
- `crossing`, `on-plank` and `jumping` don't move anyone yet. Crossing and jumping are later steps in plan 181.

**Left open**
- **Tests:** run `node --test tests/crowd.test.js tests/physics.test.js tests/main.test.js tests/sound.test.js tests/sound_mapping.test.js`.
- **Side members aren't in the game:** nothing calls `populateSides` yet. Before something does, three things need handling:
  - A soft reset would slide the side members along the beam.
  - The fresh crowd created after a reset would need populating too.
  - The renderer doesn't place anyone on the ground. Step 8 covers drawing, but the plan's steps don't clearly cover the other two or the call itself, so add them to step 5.
- **Narrow side areas:** side members stand within 0.08 beam units past each edge (the existing `DESPAWN_MARGIN`), so four per side will overlap visually. Step 5 asks for no overlap while crossing, so you may want wider side areas then.
- **Review:** no independent review was run.
```

### Run 186: Plan 181, step 5: Crossing the plank between sides (claude_code, sonnet; done)
Asked: In js/crowd.js, members on one side walk onto the plank and across it to the other side at random intervals, then settle and wait again. Use the side model and states from the previous step. Walking speed comes from config.js. Members must never overlap one another on the way.
Files changed: `STATE.md`, `js/config.js`, `js/crowd.js`, `tests/crowd.test.js`
Agent's report:
```
Side members now cross the plank to the other side, then settle and wait again, but **you won't see it in the game yet** because nothing calls `populateSides`. I also **couldn't run any tests**: `node` needed approval, so I only checked the code by reading it.

## How crossing works
- **Timing:** each waiting member gets a random wait of 8–30 s, then sets off once it's nearest the plank on its side and the way is clear.
- **Speed:** it uses `CASUAL_WALK_SPEED` from `config.js`, with the usual small variation per member.
- **No overlap:**
  - Crossers on the plank all head the same way.
  - A faster one queues behind a slower one, at least `MIN_SPACING` (0.04) apart.
  - Each arrival stops in front of those already waiting, so nobody walks through anyone.
- **Commute waves:** crossings and waves take turns, and whichever has waited longer goes next. With no side members, as in the game today, waves behave as before.

## Changes
| File | Change |
|---|---|
| `js/crowd.js` | Added the crossing logic. |
| `js/config.js` | Added `MIN_SPACING`, `CROSS_WAIT_MIN_SEC` and `CROSS_WAIT_MAX_SEC`. |
| `tests/crowd.test.js` | Added five tests, including a long seeded run checking overlap, stalls and that every member crosses. |
| `STATE.md` | Recorded the behaviour and open issues. |

**Wider side areas:** each side now reaches 0.32 beam units past the plank, up from 0.08, with room for all 8 members. Members can't pass each other, so with less room those farthest out might never cross.

## Left open
- **Run the tests:** `node --test tests/crowd.test.js tests/physics.test.js tests/main.test.js tests/sound.test.js tests/sound_mapping.test.js`
- **Remaining overlaps:** crossers keep clear of everyone, but commuters can still overlap each other and walk through waiting side members. On small screens, figures are drawn wider than 0.04, so crossers may visibly touch.
- **Getting it into the game:** no step in plan 181 clearly covers this. It needs:
    - calling `populateSides` at start and after a reset
    - stopping a soft reset from sliding side members along the beam
    - drawing them on the ground with walking legs (could go in step 8)
- **Screen space:** portrait screens show only about 0.13 units past each plank end, so step 8 will need to fit the side crowd in.
- **Step 6:** a member standing on the plank currently blocks all crossings. Letting members stay there needs a way to pass them, such as depth rows.
- **Balance:** several members crossing the same way would probably tip the beam, since each weighs 1.0.
- **Group movement:** from reading the logic, I expect one side to often send several members in a row. Check that it looks right once it's visible.
- **Review:** no independent review was run.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. From Milestone 2, commute waves, crowd physics, silhouette drawing and tests are done in code; overachiever, object interaction, cleanup crew and random gestures are left. Neither the HUD nor the tests have been run yet (execution was not permitted).

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6).

### Written, not yet verified
- Crowd model (`js/crowd.js`, Milestone 2): `Mediocrity.Crowd` spawn/update/total mass/centre of mass, tuned by `Config.CROWD`, injectable RNG; `walking` reverses at beam ends, `leaving` despawns past the margin. `update()` also runs commute waves (4-7 `leaving` figures every 12-18 s, from the centre toward one end, staggered 0.2-0.5 s). Tests (`node tests/crowd.test.js`, never run) cover the model, wave size/interval/exit end, mass `1.0` and the centre-of-gravity shift in `Physics.step`.
- Plank sides (plan 181 step 4): every figure has `side` (`left`/`right`/`plank`, from x against `Config.CROWD.PLANK_LEFT_X`/`PLANK_RIGHT_X`, which also set the beam ends). `STATES` adds `idle`, `crossing`, `on-plank`, `jumping` (the last two do not move yet); all but `jumping` weigh when on the plank. `Crowd.populateSides` adds `SIZE_PER_SIDE` (4) idle figures per side; the game does not call it yet.
- Crossing (plan 181 step 5, `Crowd.update`): after a random wait (`CROSS_WAIT_*`) the idle member nearest the plank walks to a free spot across. No passing, so crossers keep `MIN_SPACING`: they share one direction and queue, each side can hold all 8 (`0.32` units out), and crossings take turns with commute waves. Nothing sets off while a `walking` figure exists or a stationary one is on the plank. New tests in `tests/crowd.test.js`, never run.
- Crowd weight in physics: `Physics.step(world, dt, crowd)` and `computeTorque(world, crowd)` take an optional `Mediocrity.Crowd` crowd (total mass at its centre of mass); `computeTorque` also returns `totalMass` and `centerOfGravity`. The caller runs `Crowd.update`.
- Crowd in the game loop (`js/main.js`): created on start, updated each fixed step (held while paused or soft-resetting), passed to `Physics.step`. `world.crowd` shares `crowd.figures`, so figures draw, slide off on soft reset and weigh once. Fresh crowd after a soft reset or `app.restart()` (no UI calls it). Tests: `node tests/main.test.js`.
- Crowd drawing (`drawCrowd` in `js/renderer.js`): small ink figures (head, body, arms, legs), height `beamLength * 0.04` (min 18 px). `walking`/`leaving` swing legs
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` walks past it and is removed beyond `DESPAWN_MARGIN`, `standing` holds still. `Crowd.update` and the crowd mass readouts i…

## Files named in the task
- `js/crowd.js` (code, 14439 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
