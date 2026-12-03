# Task: Independent review

Review everything this plan built, as a reviewer who wrote none of it. Check that it works, matches what each step asked for, and has no bugs. List each problem as HIGH, MED or LOW with the file and line. Do not change any files.

The plan: Let's separate the actions of the people.  On the right they should only do work related tasks. So maybe pulling out a jackhammer, or a sledgehammer, or shovel, a lawnmower, or stuff that is related to what most people consider work.  on the left side only fun stuff.  painting, yoga, sword fighting, meditating, dancing, playing guitar, exercising.  Both sides can still talk to other stick figures.

Its steps (hub run commits):
- 1. Work activity list (ollama, run 233, done)
- 2. Fun activity list (ollama, run 234, done)
- 3. Stick-figure dialogue lines (ollama, run 235, done)
- 4. Activity data model (agent, run 236, done)
- 5. Split crowd into two sides (agent, run 237, done)
- 6. Activity poses and props (agent, run 238, done)
- 7. Figure-to-figure speech (agent, run 239, done)
- 8. Tests for sides and dialogue (agent, run 240, done)
- 9. Record the split decision (agent, run 241, done)

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 240: Plan 232, step 8: Tests for sides and dialogue (claude_code, sonnet; done)
Asked: Write tests for pickActivity(side) returning only the matching side's activities, for the side split in crowd spawning, and for the dialogue cooldown logic. Follow the test setup already in the project; if none exists, add the smallest runnable test file and say so. Do not change game behaviour.
Files changed: `STATE.md`, `tests/sides_dialogue.test.js`
Agent's report:
```
I added a new test file, `tests/sides_dialogue.test.js`, but **I haven't run it**. Both attempts to run `node` were refused because they needed approval, so I only checked the tests by reading them against the code.

## What changed
- **`tests/sides_dialogue.test.js` (new):** it follows the existing setup (`node:test`, game scripts loaded into a `vm` context, no dependencies). I used a separate file because `tests/crowd.test.js` doesn't load `data.js`.
  - **`pickActivity(side)`:** each side returns every one of its own activities and none from the other, with both a controlled and the default random source. Anything that isn't a crowd side returns `null`.
  - **Side split:** covers spawning left, right and on the centre line, the even split of starting residents, and arriving commuters, who keep their side and activity for life.
  - **Dialogue:** covers the line and reply, the range limit, figures that can't talk, the 10 s pair cooldown, the 0.6 s pause between bubbles, interrupted conversations, and line order against `notes/stick_dialogue.md`.
- **`STATE.md`:** added one line about the new tests, marked as not yet run.

Game code is unchanged, and nothing is committed.

**Delegated:** none; this was a single test file. I didn't run `ak-review`, so there is no review verdict.

## Left open
- **Run the tests:** `node --test tests/sides_dialogue.test.js`, then `node --test tests/` for the full suite.
- **Known failure:** runs 238 and 239 reported a seed-1 soft-reset failure in `tests/main.test.js`. I didn't touch it or re-check it.
- **Copied timings:** the speech range, line length, pause and cooldown are private to `js/crowd.js`, so the test repeats their values. If you retune them, update the test too.
```

### Run 241: Plan 232, step 9: Record the split decision (gemini; done)
Asked: Add a short entry to decisions.md and update STATE.md: left side is fun activities, right side is work activities, figures can talk across the centre line, and list the milestone 1 files changed. Keep it under 15 lines total. Do not change any code.
Files changed: `STATE.md`, `decisions.md`
Agent's report:
```
Recorded the Milestone 1 crowd-split decision and updated project state without modifying any code.

### What changed
- [decisions.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/decisions.md#L3-L6): Added a 4-line Plan 232 (Milestone 1) entry documenting the left-side fun / right-side work split, cross-centre dialogue, and the Milestone 1 files changed (`notes/work_activities.md`, `notes/fun_activities.md`, `notes/stick_dialogue.md`, `js/config.js`, `js/data.js`, `js/crowd.js`, `js/renderer.js`, `tests/sides_dialogue.test.js`, plus `decisions.md` and `STATE.md`).
- [STATE.md](file:///C:/Users/dwhit/AgentHubProjects/Mediocrity/STATE.md#L18): Replaced the Crowd sides line to explicitly record the left=fun / right=work split, cross-centre dialogue, `decisions.md` reference, and Milestone 1 file list (kept file at 56 lines, total diff 6 insertions / 1 deletion).

### Delegated
- None (6-line documentation-only edit across two markdown files).

### Left open
- `tests/sides_dialogue.test.js` (added in run 240) and the full `node --test tests/` suite still need to be run, and the `WORK` activity descriptions in `js/data.js` still need review (`notes/work_activities.md` has no list).
```

## Project
- Name: Mediocrity
- Type: game
- Goal: (not set)
- Stack: (not set)
- Conventions: If this is a plain HTML/JS web game (no engine), it must also work when index.html is opened by double-click (file://): use classic <script src> tags in order, no type="module", no import/export, and no fetch() of local files; keep data in .js files. Games made with an engine (Godot, Unity...) don't follow this rule; the hub's Play menu runs them.

## Project state (from STATE.md)
### Where things stand
Milestone 1 (scaffold, physics, renderer, controls, HUD) and Milestone 2's crowd are written. The title menu opens Zen theme selection, Arcade difficulty selection, Settings, and Credits. Arcade uses the existing soft reset, and Zen keeps its no-fail behavior. Arcade difficulty is measured by how long the beam holds with no drops (Easy 2:00, Medium 1:30, Hard 0:45, via a slow lean) and also changes the beam (resident weight, centring, damping, tipping angle); runs 224 and 225 and their tests have not been run yet. Run 226 added the jukebox bar and Settings > Background Tracks; its tests have not been run either (node was not allowed in that session). The last full run passed 163 tests (`node --test tests/`), covering screen navigation/Back, Easy/Medium/Hard commuter tuning, Zen no-fail, Settings `localStorage` persistence, track rotation, and both registered songs (`Porch Light Glow`, `Dusty Crate Loop`). Desktop and portrait browser checks remain unverified.

### Works
- Direct `file://` launch via `index.html` using ordered classic `<script src>` tags (`config.js` -> `data.js` -> `physics.js` -> `crowd.js` -> `renderer.js` -> `input.js` -> `hud.js` -> `sound.js` -> `songs.js` -> `music.js` -> `jukebox.js` -> `main.js`; no modules, no `fetch()`).
- Warm palette (`#C87A5A`, `#E6DEC8`, `#8E9B82`, `#2B2825`, `#F4C97A`), responsive Portrait/Landscape DPR Canvas (`MAX_DPR = 2`), and graceful texture loading with procedural fallbacks.
- Deterministic 2D seesaw physics (`js/physics.js`): normalized beam `[-1, 1]`, torque simulation with tuned heavy oiled-wood damping (`zeta ~= 0.89`), 3 Everyday Desk tiers (`1.5`, `3.5`, `6.5`), falling drops, zone detection (`4.5 deg` / `18 deg`), Golden Mean playtime clock, and 2-phase Soft Reset.
- Custom hand-drawn Canvas renderer (`js/renderer.js`): textured backdrop with analog grain/dust overlay, stippled ground shadow, rounded walnut fulcrum, 2.5D wooden beam, pulsing `#F4C97A` Golden Mean bracket (`|theta| <= 4.5 deg`), translucent drop-preview with alignment guide, and 3 Everyday Desk shapes with falling streaks, landing settle, and soft-reset mist dissolve.
- Desktop & touch drop controls (`js/input.js`): horizontal mouse hover ghost preview + alignment guide, Left-Click drop, mouse wheel & `1`/`2`/`3` weight-tier switching, mobile touch-and-drag with lift-to-drop isolated from HUD dock taps, and `240 ms` drop debouncing.
- Screen manager & opening title menu (`js/main.js`, `js/renderer.js`, `js/hud.js`, `js/input.js`, `index.html`): opens on `title` with Zen Mode, Arcade, Settings, and Credits (copy from `notes/menu_copy.md`). Menus support mouse, touch, and keyboard, with Back on every non-title screen. Credits shows a thank-you, two external links that open in new tabs, and a helper credits placeholder. The game loop runs only after `startMode()`.
- Player-facing copy and Vibe Pack unlock times live in `js/data.js` (from `notes/ui_copy.md` and GDD section 6; Slacker/Overachiever drift labels removed).

### Crowd and HUD
- Crowd sides (Plan 232, Milestone 1; see `decisions.md`): left side is fun activities (`fun`), right side is work activities (`work`), and figures keep their spawn-side affiliation and activity pose/prop. Nearby figures can talk on the same side or across the centre line using `notes/stick_dialogue.md` (one speech bubble at a time, with cooldowns). Milestone 1 files: `notes/work_activities.md`, `notes/fun_activities.md`, `notes/stick_dialogue.md`, `js/config.js`, `js/data.js`, `js/crowd.js`, `js/renderer.js`, `tests/sides_dialogue.test.js`. `notes/work_activities.md` holds no list, so the WORK descriptions in `js/data.js` need review.
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Each step up also makes residents heavier (0.15 / 0.3 / 0.5), weakens the beam's centring pull and damping, and lowers the tipping angle (18 / 16 / 14 deg), all in the `Config.ARCADE` ta
[...rest of STATE.md cut...]

## Recent decisions
- Plan 232 (Milestone 1): fun/work crowd split and cross-centre dialogue: **Sides:** left side is fun activities (`Config.SIDES.FUN`, `'fun'`), right side is work activities (`Config.SIDES.WORK`, `'work'`). Each figure keeps its spawn-side…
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
