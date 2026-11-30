# Task: Crowd behaviour tests

Write tests for the crowd side model, crossing, occupancy limit, spacing and jump landing in js/crowd.js and js/physics.js, using the project's existing test setup. Cover a full plank with waiting members and a member that jumps and lands on the correct side. Do not change game logic to pass tests without reporting it.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 188: Plan 181, step 7: Jumping off the plank (claude_code, sonnet; done)
Asked: Some members on the plank (a chance set in config.js) jump off its side. Add a ballistic arc in js/physics.js with gravity from the existing physics constants. The member lands on the ground of the side it jumped toward, then resumes idle behaviour on that side. Members who do not jump stay put.
Files changed: `STATE.md`, `js/config.js`, `js/crowd.js`, `js/main.js`, `js/physics.js`, `tests/crowd.test.js`
Agent's report:
```
Members stopped on the plank can now jump off and land beside it, but **I haven't run any tests** because `node` needed approval. I only checked the logic by reading it. You also **won't see jumps in the game yet**, because nothing calls `populateSides`.

## How jumping works
- **Who jumps:** when a member's stop on the plank ends, it jumps with a 30% chance (`JUMP_CHANCE`). Otherwise it walks on as before. I read "stay put" as: non-jumpers aren't moved and finish their stop where they stand. If they should stay on the plank for good, that needs a change.
- **Direction:** it always jumps toward the nearer end of the plank.
- **Arc:** it uses the existing `DROP_GRAVITY`, starts at the tilted plank's height and ends on the ground (`GROUND_Y`).
- **Landing:** it turns to face the plank, becomes idle on that side and later crosses again.
- **No overlap on landing:** it walks on instead if the landing spot isn't clear or someone else is in the air. While anyone is airborne, nobody sets off or moves up in the queue, and no commute wave starts. Figures can still pass over others mid-air.

## Changes
| File | Change |
|---|---|
| `js/physics.js` | Added the arc functions `createJumpArc` and `getJumpArcPoint`, plus a default `GROUND_Y`. |
| `js/crowd.js` | Added jumping and landing, and moved the free-spot search into a helper that crossings and jumps share. |
| `js/config.js` | Added `JUMP_CHANCE`, `JUMP_UP_SPEED` and `GROUND_Y`. |
| `js/main.js` | Passes the beam tilt to `Crowd.update`. |
| `tests/crowd.test.js` | Added tests for the arc, landing, not jumping and a blocked landing, plus a long run where every stopped member tries to jump. Two older tests now turn jumping off. |
| `STATE.md` | Recorded the behaviour and open issues. |

## Left open
- **Run the tests:** `node --test tests/crowd.test.js tests/physics.test.js tests/main.test.js tests/sound.test.js tests/sound_mapping.test.js`
- **Likeliest failures:** the two long-run tests, since jumps change the order in which members move.
- **Ground height:** `GROUND_Y` (-0.32) is fixed, but the drawn ground is lower on portrait or small screens, so landed figures may appear to float there.
- **Other side figures:** those that haven't jumped are still drawn at plank height, not on the ground.
- **Long jumps:** a jump from near the middle covers over half the plank in under a second, so check that it looks right once visible.
- **Manually spawned figures:** an `on-plank` figure created directly with `spawn()` still never leaves or jumps, and blocks crossings.
- **Review:** no independent review was run.
```

### Run 189: Plan 181, step 8: Draw crowd on both sides and the plank (claude_code, sonnet; done)
Asked: Update js/renderer.js so crowd members draw on the left side, the right side, on the plank and in mid-air during a jump. Sort by depth so people on the plank overlap the wood correctly and jumpers draw above the ground. Use the existing sprite or placeholder code path. Do not change the backdrop or wood-grain assets.
Files changed: `STATE.md`, `js/renderer.js`, `tests/renderer.test.js`
Agent's report:
```
The renderer now draws crowd members on both sides, on the plank and mid-jump, but **none of it has been run**. The test command needed approval, so I only checked the code and the new tests by reading them. I haven't seen it in a browser either.

**You also won't see side members or jumps in the game yet**, because nothing calls `Crowd.populateSides`. This task covered only the drawing, so I didn't add that call.

## What changed in `js/renderer.js`
| Where | How it draws |
|---|---|
| Left and right sides | Upright on the drawn ground at any beam tilt, including on portrait screens where the ground sits lower. |
| On the plank | On the wooden deck, tilting with the beam, after the wood. |
| Stepping on or off | Moves smoothly between ground and deck within 0.04 units of a plank end. |
| Jumping | Follows the existing arc, shifted to start on the deck and end on the drawn ground, turning upright as it falls. |
| Draw order | Ground figures first, then the plank, then jumpers. Within a group, figures lower on screen draw in front. |
| Crossing | Arms and legs now swing, as they do for walkers. |

It uses the same stick-figure drawing code as before, and the backdrop and wood-grain assets are unchanged. Commuters walking off an end still fade out level with the beam.

## Other files
- **`tests/renderer.test.js` (new):** covers positions, the step between ground and deck, the jump path and draw order.
- **`js/renderer.js` export:** `drawCrowd` is now exposed so the tests can call it.
- **`STATE.md`:** updated.

## Left open
- **Run the tests:** `node --test tests/renderer.test.js tests/crowd.test.js tests/physics.test.js tests/main.test.js tests/sound.test.js tests/sound_mapping.test.js`
- **Portrait screens:** there is little room past the plank ends, so I squeezed the side spots closer together to keep everyone visible. Figures there will overlap.
- **Steep step:** at the raised end of a tilted beam, a figure climbs a long way over a short distance. Check that it looks acceptable.
- **Items:** dropped objects still draw over the crowd, including jumpers.
- **Soft reset:** once side members are in the game, a reset would make them jump from the ground to the beam line and slide. Fixing that means changing `js/physics.js`.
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
- Plank sides (plan 181 step 4): every figure has `side` (`left`/`right`/`plank`, from x against `Config.CROWD.PLANK_LEFT_X`/`PLANK_RIGHT_X`, which also set the beam ends). `STATES` adds `idle`, `crossing`, `on-plank`, `jumping`; all but `jumping` weigh when on the plank. `Crowd.populateSides` adds `SIZE_PER_SIDE` (4) idle figures per side; the game does not call it yet.
- Crossing (plan 181 step 5, `Crowd.update`): after a random wait (`CROSS_WAIT_*`) the idle member nearest the plank walks to a free spot across. No passing, so crossers keep `MIN_SPACING`: they share one direction and queue, each side can hold all 8 (`0.32` units out), and crossings take turns with commute waves. Nothing sets off while a `walking` figure exists or one not mid-crossing (commuters aside) is on the plank. Tests never run.
- Plank occupancy (plan 181 step 6): a crosser may stop once (`PLANK_STOP_CHANCE`, `on-plank` for `PLANK_STAY_*` seconds); those behind wait. At most `MAX_ON_PLANK` (4) side members are on or heading onto the plank (`Crowd.getOccupancy`); commuters don't count. Ready members of the crossing side queue at its edge and all set off before the turn changes; otherwise the longest-waiting member's side goes next. Waiters on the other side stay put, leaving room for arrivals. New tests never run.
- Jumping off the plank (plan 181 step 7): when a mid-crossing stop ends, `JUMP_CHANCE` (0.3) sends the member off the nearer end on a ballistic arc (`Physics.createJumpArc`, `DROP_GRAVITY`) to `PHYSICS.GROUND_Y`, then it is `idle` there. It walks on instead if the landing spot is not clear or someone is airborne. Nobody
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` walks past it and is removed beyond `DESPAWN_MARGIN`, `standing` holds still. `Crowd.update` and the crowd mass readouts i…

## Files named in the task
- `js/crowd.js` (code, 23954 bytes, tags: js)

- `js/physics.js` (code, 29817 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
