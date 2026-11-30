# Task: Independent review

Review everything this plan built, as a reviewer who wrote none of it. Check that it works, matches what each step asked for, and has no bugs. List each problem as HIGH, MED or LOW with the file and line. Do not change any files.

The plan: the living crowd should inhabit both sides of the plank, occupy it and move in between the two.  some can jump off the side, some stay. add sound effects for the items being dropped, to sound how they might sound hitting a piece of wood.

Its steps (hub run commits):
- 1. Impact sound notes per material (ollama, run 182, done)
- 2. Item impact sounds on drop (agent, run 183, done)
- 3. Sound mapping tests (agent, run 184, done)
- 4. Plank sides and crowd side model (agent, run 185, done)
- 5. Crossing the plank between sides (agent, run 186, done)
- 6. Plank occupancy and spacing (agent, run 187, done)
- 7. Jumping off the plank (agent, run 188, done)
- 8. Draw crowd on both sides and the plank (agent, run 189, done)
- 9. Crowd behaviour tests (agent, run 190, done)
- 10. Update project state notes (agent, run 191, done)

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 190: Plan 181, step 9: Crowd behaviour tests (claude_code, sonnet; done)
Asked: Write tests for the crowd side model, crossing, occupancy limit, spacing and jump landing in js/crowd.js and js/physics.js, using the project's existing test setup. Cover a full plank with waiting members and a member that jumps and lands on the correct side. Do not change game logic to pass tests without reporting it.
Files changed: `STATE.md`, `tests/crowd.test.js`, `tests/physics.test.js`
Agent's report:
```
I added the crowd and jump tests, but **none of them have been run**: `node --test tests/*.test.js` needed approval I couldn't get. I checked the new tests by reading them against the game code, so treat them as unverified. I didn't change any game logic.

## New tests
| Behaviour | What's checked |
|---|---|
| Side model | `side`, `offBeam`, weight and occupancy stay correct through a whole crossing, both ways. |
| Occupancy | A member counts from setting off until stepping off the far edge; commuters don't count. |
| Full plank | Four are held on the plank and two queue at the edge. The fifth sets off only when a place frees up, and the member on the other side waits until all six are across. Runs from both sides. |
| Spacing | Members keep the minimum gap through the full-plank scenario and at every landing in the long runs. |
| Jump landing | From either starting side, onto either half and at both tilt directions, the member lands on the nearer side, becomes idle and can cross back. |
| Jump limits | A jump is refused if someone ahead hasn't passed the landing spot. Only one member jumps at a time, and nobody sets off or starts a commute wave mid-jump. |
| Long runs | Five seeded 30-minute simulations check every landing's side and position, with jumps to both sides. |
| Arc (`js/physics.js`) | It lands exactly on target from different heights, and with no upward speed it only falls. |

## Files changed
- **`tests/crowd.test.js`:** new behaviour tests, plus a fix to one older test, "despawning one figure does not skip the others". By my reading it would fail because it compares a list created inside the test sandbox with an ordinary one, which strict comparison rejects. Its checks are otherwise the same.
- **`tests/physics.test.js`:** two jump arc tests.
- **`STATE.md`:** notes where the new tests are and that they haven't been run.

## Left open
- **Run the tests:** `node --test tests/crowd.test.js tests/physics.test.js tests/renderer.test.js tests/main.test.js tests/sound.test.js tests/sound_mapping.test.js`
- **If something fails:** it could be a mistake in a test or a real game bug. I found no game bug by reading, but that doesn't rule one out.
- **Not visible in the game yet:** nothing calls `Crowd.populateSides`, so these behaviours only happen in tests.
- **Review:** no independent review was run.
```

### Run 191: Plan 181, step 10: Update project state notes (claude_code, sonnet; done)
Asked: Update STATE.md and decisions.md to record the plank-side crowd model, the jump and occupancy rules, and the item impact sound design. Keep the edit short and in the existing style.
Files changed: `STATE.md`, `decisions.md`
Agent's report:
```
I updated both notes files. This was a documentation-only change, checked against `js/crowd.js`, `js/sound.js` and the settings they use; I didn't run any tests.

- **`decisions.md`:** added two short sections:
  - **Plank-side crowd:** the side model, no passing, the occupancy limit, turn order, jump trigger and limits, and landing.
  - **Item impact sounds:** how the sounds are synthesised, the shared plank knock, which material each item uses, playback, and mute.
- **`decisions.md`, existing entry:** reworded the "State machine" bullet to say unlisted states are ignored, and noted that plan 181 added more states.
- **`STATE.md`:** the plank, jump and sound details were already there, so I only updated "Where things stand". It now mentions the plan 181 work and points to `decisions.md`.

**Still open**
- Side members don't appear in the game yet because nothing calls `populateSides`. Check the soft reset issue under "Watch out for" in `STATE.md` before adding that call.
- The notes still record the tests as never run, and the sounds and new crowd drawing as not yet heard or seen in a browser.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) is written. From Milestone 2, commute waves, crowd physics, silhouette drawing and tests are done in code; overachiever, object interaction, cleanup crew and random gestures are left. Plan 181 added item impact sounds and the plank-side crowd (crossing, occupancy limit, jumping); side members don't appear in the game yet (`populateSides` is not called). Design choices are in `decisions.md`. Neither the HUD nor the tests have been run yet (execution was not permitted).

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
- Jumping off the plank (plan 181 step 7): when a mid-crossing stop ends, `JUMP_CHANCE` (0.3) sends the member of
[...rest of STATE.md cut...]

## Recent decisions
- Milestone 2: crowd, first part (commute waves): **State machine:** `walking` turns around at a beam end, `leaving` walks past it and is removed beyond `DESPAWN_MARGIN`, `standing` holds still. `Crowd.update` and the crowd mass readouts i…
- Plan 181: plank-side crowd, occupancy and jumping: **Side model:** `side` (`left`/`right`/`plank`) and `offBeam` follow x; the plank edges count as plank. Side members cycle through `idle`, `crossing`, `on-plank` (a stop on the way) and…
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
