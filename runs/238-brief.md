# Task: Activity poses and props

In js/renderer.js, draw a simple stick-figure pose and a prop for each activity in WORK and FUN (for example a jackhammer, shovel, paintbrush, guitar, yoga pose, sword). Use the activity's name from js/data.js to pick the pose. Keep drawing cheap, reuse existing stick-figure drawing code, add no assets and no new dependencies. Touch only js/renderer.js and js/data.js.

## Earlier in this thread
This task follows on from the runs below (oldest first). Their changes are already in the project folder; open the files if you need them.

### Run 236: Plan 232, step 4: Activity data model (claude_code, sonnet; done)
Asked: Read notes/work_activities.md and notes/fun_activities.md. In js/data.js add two activity lists: WORK (from the work file) and FUN (from the fun file), each entry with name, description and a side tag ('work' or 'fun'). Add a pickActivity(side) helper that returns a random entry from that side's list. Keep the existing data unchanged; no new dependencies; no edits outside js/data.js and js/config.js (for side constants only).
Files changed: `js/config.js`, `js/data.js`
Agent's report:
```
I added the `WORK` and `FUN` activity lists and `pickActivity(side)`, but **none of it has been run or tested**, and the `WORK` descriptions didn't come from your notes file.

## Check the work list
`notes/work_activities.md` has no activities in it. Run 233 saved a copy of its prompt context there instead.

- **Names:** I used the eight tools listed in `runs/233-brief.md`: jackhammer, sledgehammer, shovel, lawnmower, wheelbarrow, paint roller, chainsaw and pickaxe.
- **Descriptions:** I wrote these myself, and a comment in `js/data.js` says so. Review them, or regenerate the notes file and copy its text in.

## Changes
- **`js/config.js`:** added `Config.SIDES = { WORK: 'work', FUN: 'fun' }`.
- **`js/data.js`:**
  - Added `Data.WORK` and `Data.FUN`, with 8 entries each (`name`, `description`, `side`). `FUN` matches `notes/fun_activities.md`.
  - Added `Data.pickActivity(side)`, which returns a random entry from that side, or `null` for any other value. It also accepts an optional random function for tests.
  - Existing data is unchanged. `data.js` now needs `config.js` loaded first, which `index.html` already does.

**Delegated:** none; this was a small two-file edit in a hub run.

## Left open
- **Tests:** `node --test tests/` and a quick check of the helper both needed approval and didn't run. Please run the tests.
- **New test:** I didn't add one for `pickActivity`, because the task limited edits to those two files.
- **Review:** no independent code review was run.
- **`STATE.md`:** I didn't update it, for the same file limit. Plan 232's final step covers `STATE.md`, and it should note that the work notes file is still broken.
```

### Run 237: Plan 232, step 5: Split crowd into two sides (claude_code, sonnet; done)
Asked: In js/crowd.js and js/config.js, divide the play area at the centre line. Figures spawned on the left get side 'fun' and an activity from pickActivity('fun'); figures on the right get side 'work' and pickActivity('work'). Figures can still walk across the centre line and talk. Keep the existing physics and input behaviour. No new dependencies; touch only js/crowd.js, js/config.js and js/data.js.
Files changed: `STATE.md`, `js/config.js`, `js/crowd.js`
Agent's report:
```
Figures now get a crowd side at the centre line: `fun` on the left or `work` on the right, plus an activity from that side's list. **I haven't run or tested any of it**, because `node` and `git diff` needed approval in this session.

## Changes
- **`js/config.js`:** added `Config.CROWD.CENTRE_LINE_X = 0.0`.
- **`js/crowd.js`:**
  - Each figure gets `figure.crowdSide` and `figure.activity` when it spawns, and keeps both for life. Walking and talking across the line work as before.
  - I didn't use `figure.side` for `fun`/`work`: the physics and movement code already uses it for position (`left`/`plank`/`right`), so overwriting it would break them.
  - Commuters all spawn exactly on the centre line, so they join the side of the half they walk toward. Any other figure spawned exactly on the line goes by the direction it faces.
  - If `data.js` isn't loaded, as in some tests, `activity` is `null`.
- **`js/data.js`:** no change needed.
- **`STATE.md`:** added a line about crowd sides.

I didn't change any physics or input code. Picking an activity does draw from the crowd's random number generator, so seeded runs with `data.js` loaded will play out differently than before.

## Left open
- **Tests:** please run `node --test tests/`. I added no new test because the task limited which files I could edit. Useful checks would be side assignment at spawn, for commuters, and after a figure crosses the line.
- **Nothing visible yet:** the renderer doesn't draw `crowdSide` or `activity`, and the activity doesn't change what a figure does.
- **Work descriptions:** `notes/work_activities.md` still has no activity list, so the `WORK` descriptions in `data.js` need your review.
- **Review:** no independent code review was run.

**Delegated:** none; this was a small edit in a hub run.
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
- Crowd sides: each figure keeps `crowdSide` (`fun` left of `CROWD.CENTRE_LINE_X`, `work` right; centre-spawned commuters take the half they head for) and an `activity` from `js/data.js`. `figure.side` is still position (`left`/`plank`/`right`). Not drawn yet; tests not run. `notes/work_activities.md` holds no list, so the WORK descriptions in `data.js` need review.
- Arcade starts with four, six, or eight residents on Easy, Medium, or Hard, with faster waves and walking at higher difficulties. Each step up also makes residents heavier (0.15 / 0.3 / 0.5), weakens the beam's centring pull and damping, and lowers the tipping angle (18 / 16 / 14 deg), all in the `Config.ARCADE` table. Arcade's lean (`levelSeconds` 120 / 90 / 45; `stepLean` in `js/physics.js`) builds a torque from zero each round so the beam tips after that long without drops. After a tip it builds toward the other side, and it swings within ±`LEAN_CAP_FRACTION` of the tipping torque.
[...rest of STATE.md cut...]

## Recent decisions
- Music: stem songs that follow the beam (first song: Porch Light Glow): **Data:** songs live in `js/songs.js` (`Mediocrity.Songs.list`). Each has an `id`, a `title` and `stems`; each stem has a `src` in `assets/audio/` and a mix curve per…
- Plan 213: menus, Zen and Arcade, Settings, Credits, second song: **Screens:** `js/main.js` opens on `title` (Zen Mode, Arcade, Settings, Credits). Zen goes to theme select (`Config.ZEN.THEMES`, only Everyday Desk for now), Arcade to diff…
- Crowd rules (run 206): commuters become residents: Replaces the crossing, occupancy, turn-taking, hangout and refill rules of plans 181/196 and runs 194/204.
- Milestone 2: crowd, first part (commute waves): **RNG injection:** `Crowd.createCrowd({ rng })` takes a `[0, 1)` function, default `Math.random`. All crowd randomness goes through it, so tests can seed it; the game loop uses the default.
- Plan 181: jumping: **Landing:** a ballistic arc (`Physics.createJumpArc`) to `PHYSICS.GROUND_Y`; the figure is then an `idle` resident on that side.
- Plan 181: item impact sounds: **Synthesis:** WebAudio only, no audio files. Each of the 11 materials in `notes/impact_sounds.md` mixes damped sine tones with a filtered noise burst; some bend down in pitch (`rubber`, `fruit`, `soft`).
- Plan 196: poses, idle movement and drift labels: **Poses:** residents hold a pose from `Config.CROWD.POSES` (`arms-up`, `leaning`, `hands-on-hips`, `sitting`, `arms-folded`) for `POSE_DURATION_*` s; a centre visitor may hold `figure.pose…
- Plan 196: plank object interaction: **Decoupled input:** `js/main.js` passes resting items to `Crowd.update(crowd, dt, theta, objects)` as plain `{ id, x, radius, mass }` in beam units (falling and carried items excluded), so `crowd.js`…

## Files named in the task
### `js/data.js`
```
(function (root) {
  'use strict';

  var Mediocrity = root.Mediocrity = root.Mediocrity || {};

  var SIDES = Mediocrity.Config.SIDES;

  function activities(side, rows) {
    return rows.map(function (row) {
      return { name: row[0], description: row[1], side: side };
    });
  }

  // Names: the work list brief (plan 232, step 1). notes/work_activities.md
  // holds no list, so these descriptions were written here.
  var WORK = activities(SIDES.WORK, [
    ['jackhammer', 'Stick figure breaks pavement with a jackhammer.'],
    ['sledgehammer', 'Stick figure swings a heavy sledgehammer.'],
    ['shovel', 'Stick figure digs with a shovel.'],
    ['lawnmower', 'Stick figure pushes a lawnmower across the grass.'],
    ['wheelbarrow', 'Stick figure hauls a loaded wheelbarrow.'],
    ['paint roller', 'Stick figure rolls paint on a building site.'],
    ['chainsaw', 'Stick figure cuts a log with a chainsaw.'],
    ['pickaxe', 'Stick figure chips at rock with a pickaxe.']
  ]);

  // Source: notes/fun_activities.md
  var FUN = activities(SIDES.FUN, [
    ['painting', 'Stick figure draws on a canvas.'],
    ['yoga', 'Stick figure performs yoga poses.'],
    ['sword fighting', 'Stick figure practices sword fighting.'],
    ['meditating', 'Stick figure meditates under a tree.'],
    ['dancing', 'Stick figure dances to music.'],
    ['playing guitar', 'Stick figure plays a guitar.'],
    ['exercising', 'Stick figure exercises in a park.'],
    ['juggling', 'Stick figure juggles balls.']
  ]);

  // Random entry from one side's list (Config.SIDES); null for any other side.
  // rng is an optional [0, 1) function, default Math.random.
  function pickActivity(side, rng) {
    var list = side === SIDES.WORK ? WORK : side === SIDES.FUN ? FUN : null;
    if (!list) return null;
    return list[Math.floor((rng || Math.random)() * list.length)];
  }

  // Player-facing copy and starter data, kept as plain JS so file:// needs no fetch().
  // Copy source: notes/ui_copy.md. Pack table: GDD section 6.
  // Physics tuning (mass, radius, thresholds) stays in js/config.js.
  Mediocrity.Data = {
    starterPackId: 'everyday_desk',

    // material: impact sound in js/sound.js (names from notes/impact_sounds.md)
    tiers: {
      light: {
        label: 'Light',
        itemName: 'Paperclip & Sticky Note',
        tagline: 'Tiny but mighty.',
        material: 'metal' // the paperclip is what clicks on the plank
      },
      medium: {
        label: 'Medium',
        itemName: 'Ceramic Coffee Mug',
        tagline: 'Balanced and cozy.',
        material: 'ceramic'
      },
      heavy: {
        label: 'Heavy',
        itemName: 'Thick Hardcover Manual',
        tagline: 'Dense and reassuring.',
        material: 'paper'
      }
    },

    // Keyed by the zone ids in Config.ZONES
    zones: {
      slackers: {
        position: 'Left Drift',
        description: 'Casually off-center.',
        whisper: 'Feeling a bit light.'
      },
      golden_mean: {
        position: 'Center Balance',
        label: 'The Golden Mean',
        description: 'Perfect equilibrium.',
        whisper: "Everything's just right."
      },
      overachievers: {
        position: 'Right Drift',
        description: 'Tightly weighted.',
        whisper: 'Slightly top-heavy, but okay.'
      }
    },

    // Ordered by unlock requirement (seconds of Golden Mean playtime)
    vibePacks: [
      { id: 'everyday_desk', name: 'Everyday Desk', unlockSeconds: 0 },
      { id: 'analog_lounge', name: 'Analog Lounge', unlockSeconds: 30 * 60 },
      { id: 'zen_garden', name: 'Zen Garden', unlockSeconds: 90 * 60 },
      { id: 'sunday_morning', name: 'Sunday Morning', unlockSeconds: 180 * 60 }
    ],

    hud: {
      playedLabel: 'PLAYED',
      dockLabel: 'Weight selection',
      muteLabel: 'Mute audio'
    },

    WORK: WORK,
    FUN: FUN,
    pickActivity: pickActivity
  };
})(typeof window !== 'undefined' ? window : globalThis);
```

- `js/renderer.js` (code, 108131 bytes, tags: js)

## Output rules
- Change only what this task needs. Stay inside this project folder.
- Do not edit `project.yaml` or anything in `runs/`.
- Do not run `git commit`; the hub commits your changes after the run.
- If this run changed where the project stands, update `STATE.md` (the sections above
  `## Recent runs`; the hub writes that one). Replace stale lines rather than adding,
  and keep the file under 60 lines.
- Finish with a short report: what you changed, which files, and anything left open.
