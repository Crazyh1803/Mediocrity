# Task: Follow-up: Refine Stick Figure Actions

Allow the figures to use the full depth of the board to walk and do all their actions. When they jump off the board make them fade away pixel by pixel like in an 8 bit video game

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 247: Refine Stick Figure Actions (claude_code, sonnet; done)
Asked: I want to brainstorm ideas for the stick figures to do so that we have about 20 unique actions for each side, both the work side and the pleasure side.  Also we need to be sure that they don't do actions on top of each other, it is ok to do an action  over a figure that is just standing, but not a figure that is already doing an action.  We can also add pathing to use the full width of the plank.  Also remove the action of swimming in the coffee, it didn't work and I want to remove it.
Files changed: `STATE.md`, `decisions.md`, `js/config.js`, `js/crowd.js`, `js/data.js`, `js/renderer.js`, `notes/fun_activities.md`, `notes/work_activities.md`, `tests/actions.test.js`, `tests/crowd.test.js`, `tests/main.test.js`, `tests/sides_dialogue.test.js`
Agent's report:
```
I made all four changes, but **none of it has been run or viewed in a browser**: `node` needed approval in this session. Treat it as untested.

## What changed
**40 actions, 20 per side** (8 existing plus 12 new on each):

| Side | New actions |
|---|---|
| Work | sweeping, hammering, sawing, typing, phone call, presenting, mopping, welding, stacking boxes, raking, climbing a ladder, surveying |
| Fun | fishing, flying a kite, reading, napping, blowing bubbles, jumping rope, hula hooping, drumming, stargazing, playing with a yo-yo, roasting marshmallows, sipping tea |

Each new one has its own animated pose and simple prop. The lists are also in `notes/work_activities.md` and `notes/fun_activities.md`, so you can cross out or swap any ideas. The old work notes file held stray prompt text instead of a list, so I replaced it.

**A change in behaviour:** a figure used to keep one activity for life and showed it whenever it was still. Now it keeps its side, picks a new action each time, and just stands in between.

**No actions on top of each other**
- Side actions, talking, sword fights and item use each claim a stretch of plank, including while a figure is walking over to start.
- A new one only starts if that stretch is free. It can cover a figure that is only standing.
- Walkers can still pass in front of or behind someone who is acting.

**Using the full plank:** figures now prefer roomy spots anywhere along it, often walking there before acting, while keeping the crowd's own weight close to balanced. They can stand slightly nearer the ends than before.

**Swimming in the coffee:** removed. Figures only lean on the mug now.

## Files
- **Game:** `js/data.js`, `js/config.js`, `js/crowd.js`, `js/renderer.js`
- **Tests:** new `tests/actions.test.js`; updated `crowd.test.js`, `main.test.js` and `sides_dialogue.test.js`
- **Docs:** both activity notes, `decisions.md`, `STATE.md`

**Delegated:** none. I did it all in this session, with no independent review.

## Still to check
- **Run `node --test tests/`.** The seeded crowd tests are the most likely to fail, since figures now move and choose differently. In particular, check that someone is always talking, items still get used regularly and the beam doesn't tip on its own.
- **Look at it in a browser**, on desktop and in a narrow portrait window. The new drawings and the width given to each action are estimates, so some props may look off or sit too close. A crowded Hard Arcade game on a phone has the least room, so figures there may stand around more.
```

### Run 248: Follow-up: Refine Stick Figure Actions (claude_code, opus; done)
Asked: Please add these changes to the game. In addition add more varied conversation to their conversation bubbles, they don't have to be about the game they can be about their make believe lives.
Files changed: `STATE.md`, `decisions.md`, `js/crowd.js`, `notes/stick_dialogue.md`, `tests/sides_dialogue.test.js`
Agent's report:
```
The stick figures now have much more to talk about: 35 conversation pairs (a line and a reply), up from 6. **None of this has been tested or viewed in a browser.** Running `node` needed approval again in this session, so the tests from this run and from run 247 have still never run.

**About "add these changes to the game":** the run 247 changes are already in the project files. That covers the 20 actions per side, no overlapping actions, using the full plank, and removing coffee swimming. There was nothing left to add for those, so this run only changed the dialogue.

**New conversation lines:** 29 of the new pairs are small talk about their made-up lives. For example:
- "My cat learned to open the fridge." / "Does she at least close it after?"
- "We adopted a three-legged dog." / "Please tell me you named him Tripod."
- "Went camping. A raccoon stole my socks." / "Honestly, he probably needed them more."
- "I took a pottery class and made a bowl." / "Is it a bowl or a very brave plate?"

Others cover a tuba, a houseplant named Gerald, Bigfoot, a mystery novel, a parrot and sourdough. The 6 original game-talk pairs are spread among them. Pairs still play in order, starting with "Hello, how are you?", and loop back to the start after the last one.

**Files changed**
- `notes/stick_dialogue.md`: the script you can edit.
- `js/crowd.js`: the same lines in `SPEECH_LINES`. The game reads its copy here, so edits to the notes file need copying here too.
- `tests/sides_dialogue.test.js`: the test used to expect exactly 12 lines and stop after 200 seconds. It now accepts the longer script and allows time for every pair to play.
- `STATE.md` and `decisions.md`: updated to match.

**Still open**
- Run `node --test tests/`. This checks run 247's action changes and this run's dialogue.
- Look at it in a browser. Speech bubbles wrap long lines, so the new lines should fit, but nobody has seen them on screen yet.
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty is measured by how long the beam holds with no drops (Easy 2:00, Medium 1:30, Hard 0:45, via a slow lean) and also changes the beam (resident weight, centring, damping, tipping angle); runs 224 and 225 and their tests have not been run yet. Run 226 added the jukebox bar and Settings > Background Tracks; its tests have not been run either (node was not allowed in that session). The last full run passed 163 tests (`node --test tests/`), covering screen navigation/Back, Easy/Medium/Hard commuter tuning, Zen no-fail, Settings `localStorage` persistence, track rotation, and the two songs registered at the time. Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `jukebox.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Crowd sides (see `decisions.md`): left spawns are `fun`, right are `work`, kept for life. Each side has 20 actions (`js/data.js`, `notes/*_activities.md`; drawings in `js/renderer.js`); figures pick a new one each time and otherwise just stand. Actions never overlap each other (they may cover a standing figure), and figures walk across the whole plank to find room. Nearby figures also talk (`notes/stick_dialogue.md`, mirrored in `js/crowd.js` `SPEECH_LINES`; 35 line-and-reply pairs, mostly small talk about their made-up lives, played in order and wrapped; one bubble at a time). Runs 247 (actions: spacing, pathing, 24 new drawings, swimming removed; `tests/actions.test.js`) and 248 (dialogue) have not been run or seen in a browser (node needed approval in both sessions).
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Each step up also makes residents heavier (0.15 / 0.3 / 0.5), weakens the
[...rest of STATE.md cut...]

## Recent decisions
- Plan 232 (Milestone 1): fun/work crowd split and cross-centre dialogue: **Sides:** left side is fun activities (`Config.SIDES.FUN`, `'fun'`), right side is work activities (`Config.SIDES.WORK`, `'work'`). Each figure keeps its spawn-side…
- Stick figure actions: 20 per side, no overlap, no swimming: **Actions:** 20 work and 20 fun entries in `js/data.js` (mirrored in `notes/*_activities.md`), each with a `reach` `[behind, ahead]` in figure heights. Figures keep their side f…
- Music: stem songs that follow the beam (first song: Porch Light Glow): **Data:** songs live in `js/songs.js` (`Mediocrity.Songs.list`). Each has an `id`, a `title` and `stems`; each stem has a `src` in `assets/audio/` and a mix curve per…
- Plan 213: menus, Zen and Arcade, Settings, Credits, second song: **Screens:** `js/main.js` opens on `title` (Zen Mode, Arcade, Settings, Credits). Zen goes to theme select (`Config.ZEN.THEMES`, only Everyday Desk for now), Arcade to diff…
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
